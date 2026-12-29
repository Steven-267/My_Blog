---
slug: java-timeout
title: "Why is my CompletableFuture task still running after the request times out?"
description: "Run the same Java task with get, orTimeout and two versions of cancel(true). See how the worker can still execute the next line after isDone returns true."
---

Imagine an endpoint that exports a report. A worker computes the report and writes it to a file. The caller will wait at most 500 milliseconds. You add `orTimeout` to the `CompletableFuture`, and the frontend gets a timeout right on schedule. A little later, the file shows up in the downloads list anyway.

It’s tempting to add `future.cancel(true)`. If the timeout has already completed the future, that cancellation comes too late. Even if you call it earlier, the running task may still write the file.

Let’s turn this into a repeatable experiment. After the timeout, can the worker execute the next line?

## Four runs of the same task

I paused the worker just before the write. The main thread triggered a timeout or cancellation and immediately recorded the state of the future. Only then did I check how far the worker got.

| Action on the main thread | isDone | isCancelled | Worker outcome |
| --- | --- | --- | --- |
| `get(50, MILLISECONDS)` | false | false | Wrote after release |
| `orTimeout(50, MILLISECONDS).join()` | true | false | Wrote after release |
| `CompletableFuture.cancel(true)` | true | true | Wrote after release |
| `Future.cancel(true)` on the handle from `pool.submit` | true | true | Interrupted while waiting |

Look at the last two rows. The flags are identical. One worker reached the write, and the other entered the exception handler. Logging only `isDone()` and `isCancelled()` at the endpoint won’t tell those outcomes apart.

## Control the timing without guessing how long to sleep

Two `CountDownLatch` instances establish the order. The `started` latch confirms that the task is already running, ruling out cancellation while it’s still queued. The `release` latch holds the worker just before the write. In the first three runs, I release it after recording the state. In the fourth, I leave it closed to see whether an interrupt can get the worker out of the wait.

An independent future, `outcome`, records which path the worker took, either “write” or “interrupted”. The experiment never creates a file. If we used the future under test to report the outcome, the timeout would complete it and hide what happened next.

Save the code as `TimeoutLab.java` and run `java TimeoutLab.java` with JDK 11 or 17. I ran it 20 times on each version. Every run matched the table.

```java
import java.util.concurrent.*;
import static java.util.concurrent.TimeUnit.*;

public class TimeoutLab {
    public static void main(String[] args) throws Exception {
        for (String mode : new String[]{"get", "orTimeout", "cancel", "submit"}) {
            run(mode);
        }
    }

    static void run(String mode) throws Exception {
        var pool = Executors.newSingleThreadExecutor();
        var started = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        var outcome = new CompletableFuture<String>();
        Runnable job = () -> {
            started.countDown();
            try {
                release.await();
                outcome.complete("write");
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                outcome.complete("interrupted");
            }
        };
        try {
            boolean viaSubmit = mode.equals("submit");
            Future<?> f = viaSubmit ? pool.submit(job) : CompletableFuture.runAsync(job, pool);
            if (!started.await(2, SECONDS)) throw new AssertionError("Worker did not start");

            try {
                switch (mode) {
                    case "get": f.get(50, MILLISECONDS); break;
                    case "orTimeout":
                        ((CompletableFuture<?>) f).orTimeout(50, MILLISECONDS).join();
                        break;
                    default: f.cancel(true);
                }
            } catch (TimeoutException e) {
                // Timed out waiting in get
            } catch (CompletionException e) {
                if (!(e.getCause() instanceof TimeoutException)) throw e;
            }

            System.out.printf("%s done=%s cancelled=%s ", mode, f.isDone(), f.isCancelled());
            if (!viaSubmit) release.countDown();
            System.out.println(outcome.get(2, SECONDS));
        } finally {
            pool.shutdownNow();
            if (!pool.awaitTermination(2, SECONDS)) throw new AssertionError("Executor did not terminate");
        }
    }
}
```

The 50 milliseconds trigger the timeout. Even on a slow machine, the worker can’t slip past `release.await()` early. The separate 2-second limits let the experiment fail promptly if the worker doesn’t start, report its outcome or terminate.

## What changes with each operation?

**A timed wait sets a limit on one call.** [Future.get](https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/concurrent/Future.html#get(long,java.util.concurrent.TimeUnit)) throws `TimeoutException` when the wait expires. The caller can return, other callers can keep waiting for the result, and the task can still complete normally.

**orTimeout changes the state of the future itself.** Under [the JDK contract](https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/concurrent/CompletableFuture.html#orTimeout(long,java.util.concurrent.TimeUnit)), if the result is still unavailable at the deadline, the original CompletableFuture completes exceptionally with a `TimeoutException`. The call to `join()` wraps that cause in a `CompletionException`, which is why the code checks `getCause()`. The worker can still write the file. Its normal return value can no longer replace the timeout.

That affects everyone sharing the result. Suppose two pages are waiting for the same report, and one can wait only 500 milliseconds. Calling `shared.orTimeout(...)` directly gives the other page the same timeout. You can give the less patient page its own future.

```java
var shortWait = shared.copy().orTimeout(500, TimeUnit.MILLISECONDS);
```

Here, [copy()](https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/concurrent/CompletableFuture.html#copy()) creates a future that follows the original. If the copy times out first, the original can still complete normally. You only have to submit the export job once.

**Whether cancellation interrupts a thread depends on the handle you have.** The documentation for [CompletableFuture.cancel](https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/concurrent/CompletableFuture.html#cancel(boolean)) explicitly says that `mayInterruptIfRunning` has no effect in this implementation. Passing `true` won’t send an interrupt to running code.

In the last run I used the [Future](https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/concurrent/Future.html#cancel(boolean)) returned by the executor when I submitted the task. Calling `cancel(true)` on that handle attempts to interrupt the thread executing the task. Here `CountDownLatch.await()` responds to interruption, so the task enters the `catch` block. A computation loop that never checks the interrupt flag could behave quite differently.

## If the export really needs to stop

First find out whether anyone else is waiting for the report. If the user just closed a preview and the service still needs the file, limit only that caller’s wait. If the request owns the task exclusively and the result becomes useless after the timeout, keep the handle returned by the executor and try cancelling it.

Next, locate the most time-consuming step. A loop producing a report can check for interruption between batches. If the task is stuck in a remote query, configure timeouts on the client that actually makes the request and check whether it supports cancellation. An interrupt can’t undo a completed write. When the user retries, the export service still needs a stable business identifier to recognize a duplicate request.

One detail belongs strictly to this experiment. Each run owns a dedicated executor, so the `finally` block calls `shutdownNow()` and checks [awaitTermination](https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/concurrent/ExecutorService.html#awaitTermination(long,java.util.concurrent.TimeUnit)) to confirm it stopped. Production services often share a pool across requests. Shutting it down would affect other people’s tasks too.

The next time an endpoint returns while the worker keeps running, log three timestamps for the same export. When did the caller stop waiting? When did the job leave the worker thread? When was the file actually written? Those separate timestamps make it much easier to decide where to impose a timeout and where to request cancellation.
