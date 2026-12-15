---
date: 2026-12-15
column: 开源实践
art: redis
title: Redis 为什么把键名当成了命令？一次 ioredis 修复记录
description: 只用一个 Node.js 脚本复现丢失的 GET，看看一行改动为什么能修好自动管线。
category:
  - 后端
tag:
  - Redis
  - Node.js
  - 开源贡献
author: Steven267
isOriginal: true
---

假设你要读的 Redis 键叫 `wizard`。你想拿到它的原始字节，写下这行代码。

```js
await redis.callBuffer("get", "wizard")
```

如果键不存在，应该拿到 `null`。可这次 Redis 却说，它不认识 `wizard` 这条命令。

**键名怎么跑到了命令的位置上？** 这个细节比报错本身更有用。即使一个字节都没读回来，光看服务端尝试执行的命令，就能把排查范围缩到请求发出之前。

2024 年，有人在 ioredis 的 [Issue #1923](https://github.com/redis/ioredis/issues/1923) 里给出了这个例子。两年后，我提交的 [PR #2354](https://github.com/redis/ioredis/pull/2354) 修复了它。除去回归测试，客户端实现只改了一行。最值得讲讲的是怎样找到这一行。

## 用三种写法读同一个键

ioredis 提供了两个很好的对照组。`call` 和 `callBuffer` 都让调用者自己传命令名，`getBuffer` 和 `callBuffer` 则都能以 Buffer 形式返回这个键的值。

我用 ioredis 6.1.1 在客户端准备发送命令时记下了参数。

| 调用 | 关闭自动管线 | 开启自动管线 |
| --- | --- | --- |
| `call("get", "wizard")` | `get wizard` | `get wizard` |
| `getBuffer("wizard")` | `get wizard` | `get wizard` |
| `callBuffer("get", "wizard")` | `get wizard` | **`wizard`** |

第三行少了一个词。前两行分别说明，读 Buffer 和动态传命令名都能在自动管线里正常工作。把这两件事放在一起，才触发了问题。

## 不启动 Redis，也能看到少掉的参数

在空目录中安装两个版本，给它们取不同的包名，方便在同一进程里对比。

```sh
npm init -y
npm install before@npm:ioredis@6.1.1 after@npm:ioredis@6.2.0
```

把下面的代码保存成 `probe.cjs`，然后运行 `node probe.cjs`。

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

这里用 `lazyConnect` 推迟连接，再临时替换这个测试实例的 `sendCommand`。普通调用和自动管线里的命令最终都会经过它。函数把即将发送的命令记到 `sent` 里，随后模拟返回两个字节 `ok`，让三个 Promise 都能结束。

打开自动管线时，两次运行的 `sent` 分别是下面这样。

```text
6.1.1   [ ['get', 'wizard'], ['get', 'wizard'], ['wizard'] ]
6.2.0   [ ['get', 'wizard'], ['get', 'wizard'], ['get', 'wizard'] ]
```

有个容易漏掉的现象。两次的 `binary` 都是 `[false, true, true]`。这个模拟函数无论收到什么命令都会回复 `ok`，所以只检查返回值类型，旧版照样通过。这个实验适合看客户端组装了什么。要把它变成每次提交都能跑的回归测试，还得再走一步。

## 只有一条请求，也会进入管线吗？

可以把上面数组里的前两项删掉，只留 `db.callBuffer("get", "wizard")`。在 6.1.1 里打开自动管线，记录到的命令仍然是 `["wizard"]`。

原因藏在[调度代码](https://github.com/redis/ioredis/blob/v6.2.0/lib/autoPipelining.ts#L203-L224)里。收到第一条符合条件的命令时，ioredis 就会创建管线，用 `setImmediate` 安排稍后执行。这样在它真正发出之前，后来的命令还有机会加入同一批次。即使没有第二条命令，第一条也已经走进了这段逻辑。

这给排查省了不少事。复现时可以直接去掉并发和循环，只留一次读取，沿着这一个请求往下看。

## 一次调用，为什么要取两次命令名？

先看 [Commander 生成命令方法的代码](https://github.com/redis/ioredis/blob/v6.2.0/lib/utils/Commander.ts#L100-L167)。像 `getBuffer` 这种方法，生成时就知道命令名是 `get`。`callBuffer` 什么命令都能接，只能在调用时用 `args.shift()` 取出第一项。

执行完这一步，手里有三份信息。

```text
functionName = "callBuffer"
commandName  = "get"
args         = ["wizard"]
```

直接发送时，ioredis 把 `commandName` 和 `args` 分别交给 `Command` 的构造函数，这样拆完全合理。

打开自动管线后，客户端要把命令先放进队列。它会在 Pipeline 对象上再调用一次同名方法。想象一下，这时如果只把剩下的 `args` 传过去，就相当于写了下面这行。

```js
pipeline.callBuffer("wizard")
```

第二次进入通用方法时，`shift()` 又取走了第一项。到这里，`wizard` 就成了命令名。

原来的代码已经给 `call` 补回了命令名。[这次改动](https://github.com/redis/ioredis/commit/def0327c9f1f4a31fc089ccc76999449810bda96) 让 `callBuffer` 也在同一处把它放回去。

```diff
- if (functionName === "call") {
+ if (functionName === "call" || functionName === "callBuffer") {
    args.unshift(commandName);
  }
```

这个条件不能直接删掉。给 `getBuffer` 也补一次，就会把原本正确的调用变成 `pipeline.getBuffer("get", "wizard")`，凭空多出一个参数。

## 回归测试为什么改用 ECHO？

前面的实验中，模拟函数总是回答 `ok`。要让测试在命令名丢失时可靠地失败，服务端就得认命令。

我在[合入仓库的测试](https://github.com/redis/ioredis/blob/v6.2.0/test/unit/autoPipelining.ts#L61-L82)里用了 [ECHO](https://redis.io/docs/latest/commands/echo/)。它会原样返回参数，不用先写入数据。模拟服务端只对 `echo` 回显，同时发起 `call("echo", "text")` 和 `callBuffer("echo", "binary")`，先确认两条命令都进了自动管线，再核对结果。

- 第一条必须得到字符串 `"text"`。
- 第二条必须得到 `Buffer.from("binary")`。

用两个不同的值还有个好处。哪怕命令都发对了，回复给错了调用方，测试也能发现。

修复已随 [ioredis 6.2.0](https://github.com/redis/ioredis/releases/tag/v6.2.0) 发布。如果旧项目暂时不方便升级，读取这个键时可以先改用 `redis.getBuffer("wizard")`。它走过同一条自动管线，只是从一开始就知道自己要发的是 `GET`。
