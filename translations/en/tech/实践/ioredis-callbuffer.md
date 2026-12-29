---
slug: ioredis-callbuffer
title: "How a Redis command lost its name"
description: "Reproduce a missing GET with a single Node.js script and trace the one-line fix for auto-pipelining in ioredis."
---

Suppose you have a Redis key called `wizard`. You want the raw bytes of its value, so you write

```js
await redis.callBuffer("get", "wizard")
```

If the key doesn’t exist, you expect `null`. This time Redis says it doesn’t recognize the command `wizard`.

**How did the key end up in the command’s place?** That detail tells us more than the error alone. Even without a single byte of the value, the name Redis tried to execute points us back to how the client assembled the request.

Someone posted this example in [ioredis issue #1923](https://github.com/redis/ioredis/issues/1923) in 2024. Two years later, I submitted the fix in [PR #2354](https://github.com/redis/ioredis/pull/2354). Aside from the regression test, the client needed a one-line change. The interesting part was finding that line.

## Three ways to read the same key

ioredis gives us two useful comparisons. Both `call` and `callBuffer` let the caller supply the command name. Both `getBuffer` and `callBuffer` can return the value of this key as a Buffer.

Using ioredis 6.1.1, I recorded the arguments just as the client was about to send the command.

| Call | Auto-pipelining off | Auto-pipelining on |
| --- | --- | --- |
| `call("get", "wizard")` | `get wizard` | `get wizard` |
| `getBuffer("wizard")` | `get wizard` | `get wizard` |
| `callBuffer("get", "wizard")` | `get wizard` | **`wizard`** |

One word is missing from the third row. The first two rows show that auto-pipelining handles a dynamic command name and a Buffer response just fine in isolation. The bug appears when we combine them.

## Catch the missing argument without starting Redis

In an empty directory, install the two versions under different package names so we can compare them in the same process.

```sh
npm init -y
npm install before@npm:ioredis@6.1.1 after@npm:ioredis@6.2.0
```

Save this as `probe.cjs` and run `node probe.cjs`.

```js
async function probe(Redis, auto) {
  const db = new Redis({ lazyConnect: true, enableAutoPipelining: auto })
  const sent = []
  db.sendCommand = cmd => {
    sent.push([cmd.name, ...cmd.args])
    cmd.resolve(Buffer.from("ok"))
    return cmd.promise
  }
  try {
    const replies = await Promise.all([
      db.call("get", "wizard"),
      db.getBuffer("wizard"),
      db.callBuffer("get", "wizard")
    ])
    console.log({ auto, sent, binary: replies.map(Buffer.isBuffer) })
  } finally {
    db.disconnect()
  }
}
async function main() {
  for (const pkg of ["before", "after"]) {
    console.log(pkg)
    await probe(require(pkg), false)
    await probe(require(pkg), true)
  }
}
main().catch(console.error)
```

The probe uses `lazyConnect` to defer the connection and temporarily replaces `sendCommand` on this test instance. Both direct calls and auto-pipelined commands eventually pass through that method. The replacement records the outgoing command in `sent` and simulates a two-byte reply, `ok`, so all three promises can settle.

With auto-pipelining on, the two versions produced these values for `sent`.

```text
6.1.1   [ ['get', 'wizard'], ['get', 'wizard'], ['wizard'] ]
6.2.0   [ ['get', 'wizard'], ['get', 'wizard'], ['get', 'wizard'] ]
```

It’s easy to miss that `binary` is `[false, true, true]` in both runs. The stub replies with `ok` to every command, so a test that checks the return types alone would pass on the old version too. This probe tells us what the client assembled. Turning it into a regression test we can run on every commit takes one more step.

## Can a single request enter a pipeline?

Delete the first two calls from the array and leave only `db.callBuffer("get", "wizard")`. In 6.1.1, with auto-pipelining enabled, the command still comes out as `["wizard"]`.

The [scheduling code](https://github.com/redis/ioredis/blob/v6.2.0/lib/autoPipelining.ts#L203-L224) explains why. As soon as the first eligible command arrives, ioredis creates a pipeline and schedules it with `setImmediate`. Other commands have a chance to join the batch before it goes out. Even if a second command never arrives, the first has already taken this path.

That simplified the investigation. I could drop the concurrency and the loop and follow a single read through the client.

## Why extract the command name twice for one call?

Start with [the code in Commander that generates command methods](https://github.com/redis/ioredis/blob/v6.2.0/lib/utils/Commander.ts#L100-L167). For a method like `getBuffer`, the command name `get` is known when the method is generated. The generic `callBuffer` can take any command, so it uses `args.shift()` to pick up the first argument at call time.

After that step we have three pieces of information.

```text
functionName = "callBuffer"
commandName  = "get"
args         = ["wizard"]
```

When sending directly, ioredis passes `commandName` and `args` separately to the `Command` constructor. Splitting them here makes sense.

With auto-pipelining enabled, the client first queues the command by calling the same method again on a Pipeline object. If we pass only the remaining `args`, that second call looks like this.

```js
pipeline.callBuffer("wizard")
```

On the second trip through the generic method, `shift()` takes the first item again. This time `wizard` becomes the command name.

The code already put the command name back for `call`. [The change](https://github.com/redis/ioredis/commit/def0327c9f1f4a31fc089ccc76999449810bda96) makes `callBuffer` do the same thing at the same point.

```diff
- if (functionName === "call") {
+ if (functionName === "call" || functionName === "callBuffer") {
    args.unshift(commandName);
  }
```

The condition still matters. Putting the command name back for `getBuffer` as well would turn a perfectly good call into `pipeline.getBuffer("get", "wizard")`, adding an unwanted argument.

## Why use ECHO in the regression test?

The stub in the probe always answered `ok`. To fail reliably when a command name goes missing, the test needs a server that pays attention to which command it receives.

I used [a regression test in the repository](https://github.com/redis/ioredis/blob/v6.2.0/test/unit/autoPipelining.ts#L61-L82) built around [ECHO](https://redis.io/docs/latest/commands/echo/). It returns its argument unchanged and needs no setup writes. The mock server echoes only the `echo` command. The test starts `call("echo", "text")` and `callBuffer("echo", "binary")` together, checks that both entered the automatic pipeline, and then verifies the replies.

- The first call must return the string `"text"`.
- The second must return `Buffer.from("binary")`.

Using distinct values buys us another check. Even if both commands go out correctly, the test catches a reply routed back to the wrong caller.

The fix shipped in [ioredis 6.2.0](https://github.com/redis/ioredis/releases/tag/v6.2.0). If an older project can’t upgrade yet, `redis.getBuffer("wizard")` works for this read. It goes through the same automatic pipeline and knows from the start that the command is `GET`.
