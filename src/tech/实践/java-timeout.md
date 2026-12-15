---
date: 2026-12-29
column: 后端开发
art: java
title: 接口已经超时，为什么 CompletableFuture 里的任务还在跑？
description: 同一段 Java 任务，分别用 get、orTimeout 和两种 cancel(true) 做实验。看懂为什么 isDone 为真以后，后台代码仍然能执行下一行。
category:
  - 后端
tag:
  - Java
  - CompletableFuture
  - 并发编程
author: Steven267
isOriginal: true
---

设想一个导出接口。后台算完报表后要写入文件，调用方最多愿意等 500 毫秒。你给 `CompletableFuture` 加了 `orTimeout`，前端准时收到了超时提示。过了一会儿，文件还是出现在下载列表里。

这时最容易补上的一行是 `future.cancel(true)`。可如果它已经因超时结束，这次取消就晚了。即使提前调用，正在运行的任务也可能继续写文件。

要弄清楚原因，先把“超时以后还能不能执行下一行”变成一个可以重复验证的问题。

## 先看四次实验的结果

让工作线程停在写入前，主线程做一次超时或取消操作，立刻记录 Future 的状态，最后才看工作线程走到哪一步。

| 主线程做什么 | isDone | isCancelled | 工作线程的结果 |
| --- | --- | --- | --- |
| `get(50, MILLISECONDS)` | false | false | 放行后写入 |
| `orTimeout(50, MILLISECONDS).join()` | true | false | 放行后写入 |
| `CompletableFuture.cancel(true)` | true | true | 放行后写入 |
| `pool.submit` 返回的 `Future.cancel(true)` | true | true | 等待时收到中断 |

最值得看的是最后两行。两个布尔值完全相同，工作线程一个走进了写入分支，一个走进了异常处理分支。只在接口日志里打印 `isDone()` 和 `isCancelled()`，分不清这两种情况。

## 不靠 sleep 猜线程跑到了哪里

用两个 `CountDownLatch` 控制先后顺序。`started` 保证任务已经开始，排除“还在排队就被取消”的情况。`release` 让工作线程停在写入前。前三组实验记录状态后手动放行，最后一组保持关闭，看中断能否让任务自行退出等待。

再给工作线程一条独立的记录通道 `outcome`。它只记下“写入”或“中断”，不会真的创建文件。要是直接用被测的 Future 记录结果，超时那一刻它就已经结束了，我们反而看不到后面发生的事。

将代码保存为 `TimeoutLab.java`，使用 JDK 11 或 17 运行 `java TimeoutLab.java`。我在两个版本下各跑了 20 次，结果都与上表一致。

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
                outcome.complete("写入");
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                outcome.complete("中断");
            }
        };
        try {
            boolean viaSubmit = mode.equals("submit");
            Future<?> f = viaSubmit ? pool.submit(job) : CompletableFuture.runAsync(job, pool);
            if (!started.await(2, SECONDS)) throw new AssertionError("未启动");

            try {
                switch (mode) {
                    case "get": f.get(50, MILLISECONDS); break;
                    case "orTimeout":
                        ((CompletableFuture<?>) f).orTimeout(50, MILLISECONDS).join();
                        break;
                    default: f.cancel(true);
                }
            } catch (TimeoutException e) {
                // get 等待超时
            } catch (CompletionException e) {
                if (!(e.getCause() instanceof TimeoutException)) throw e;
            }

            System.out.printf("%s done=%s cancelled=%s ", mode, f.isDone(), f.isCancelled());
            if (!viaSubmit) release.countDown();
            System.out.println(outcome.get(2, SECONDS));
        } finally {
            pool.shutdownNow();
            if (!pool.awaitTermination(2, SECONDS)) throw new AssertionError("未退出");
        }
    }
}
```

这里的 50 毫秒用来触发超时。即使机器很慢，工作线程也不能提前越过 `release.await()`。另设的 2 秒上限是为了让实验在启动、获取结果或退出异常时及时失败。

## 三个动作分别改变了什么

**限时等待改变的是这一次调用。** [Future.get](https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/concurrent/Future.html#get(long,java.util.concurrent.TimeUnit)) 到点会抛出 `TimeoutException`。调用方可以先返回，其他人仍能等到这份结果，任务自己也能正常完成。

**orTimeout 改变了这份结果的状态。** 按 [JDK 的定义](https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/concurrent/CompletableFuture.html#orTimeout(long,java.util.concurrent.TimeUnit))，到期时如果结果还没产生，就让原来的 CompletableFuture 以 `TimeoutException` 异常完成。`join()` 把这个原因包在 `CompletionException` 里，所以代码要检查 `getCause()`。此后工作线程仍然可以写文件，只是它的正常返回值已经不能覆盖先前的超时。

这还会影响共享同一份结果的人。比如两个页面同时等同一份报表，其中一个只愿意等 500 毫秒。直接写 `shared.orTimeout(...)` 会把另一个页面也拖进同一次超时。可以给等得短的那个页面单独一份结果。

```java
var shortWait = shared.copy().orTimeout(500, TimeUnit.MILLISECONDS);
```

这里的 [copy()](https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/concurrent/CompletableFuture.html#copy()) 让副本跟随原结果完成。即便副本先超时，原结果仍然能正常完成，也不用重新提交一次导出任务。

**取消能否中断线程，取决于你拿到了什么对象。** [CompletableFuture.cancel](https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/concurrent/CompletableFuture.html#cancel(boolean)) 明确说明，参数 `mayInterruptIfRunning` 在这个实现里不起作用。给它传 `true`，正在运行的代码也收不到中断。

最后一组拿到的是线程池提交任务时返回的 [Future](https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/concurrent/Future.html#cancel(boolean))。这里的 `cancel(true)` 会尝试中断执行任务的线程。恰好 `CountDownLatch.await()` 可以响应中断，所以任务走进了 `catch`。换成一段从不检查中断标记的计算循环，结果就可能不同。

## 如果真要停止导出

先确定这份报表还有没有别人在等。用户只是关掉了预览页，后台仍然需要出文件，那就只限制这一次等待。任务归这个请求独占、超时后也确实不再需要结果时，才值得保存线程池返回的任务句柄并尝试取消。

接着找出任务里最耗时的一步。循环生成报表时可以在每批数据之间检查中断。卡在远程查询时，还要给实际使用的客户端设置超时，核对它是否支持取消。已经完成的写入无法靠中断撤销，用户点重试时，导出服务仍要凭同一个业务标识识别重复请求。

还有一处不要照搬实验。这里每组独占一个线程池，才在 `finally` 里调用 `shutdownNow()`，并通过 [awaitTermination](https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/concurrent/ExecutorService.html#awaitTermination(long,java.util.concurrent.TimeUnit)) 确认退出。线上线程池往往被多个请求共用，关掉整个池会连其他人的任务一起影响。

下次再排查“接口已经返回，后台怎么还在跑”，可以给同一份导出记录三个时刻。调用方何时停止等待，任务何时离开工作线程，文件何时真正写入。把它们分开记，哪一步需要超时、哪一步需要取消，就容易判断了。
