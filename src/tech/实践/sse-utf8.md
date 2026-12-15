---
date: 2026-12-22
column: 后端开发
art: stream
title: 用 fetch 读 SSE，为什么中文偶尔会乱码？
description: 把同一条聊天回复从不同字节处切开，复现中文乱码、JSON 解析失败和结尾丢字，再用一组不依赖服务端的测试验证读法。
category:
  - 技术教程
tag:
  - 流式输出
  - SSE
  - JavaScript
  - UTF-8
---

聊天窗口本来应该显示「你好」，结果偶尔冒出一串 `���好`。遇到这种情况，你会先查哪里？

先别急着改接口的字符集。打开浏览器控制台，复制下面四行代码。整个实验不用发出一次网络请求。

```js
const bytes = new TextEncoder().encode('你')
const decoder = new TextDecoder()
console.log([...bytes]) // [228, 189, 160]
console.log(decoder.decode(bytes.slice(0, 1)) + decoder.decode(bytes.slice(1))) // ���
```

「你」的 UTF-8 编码是三个字节，写成十六进制就是 `E4 BD A0`。第一段只有 `E4`。解码器以为输入已经结束，给这个残缺的字符补了一个替换符。第二段的 `BD` 和 `A0` 都不能独立作为开头，于是又多了两个替换符。

[上一篇聊过流式输出怎么选](https://steven-267.github.io/My_Blog/tech/教程/流式输出模式怎么选：SSE、WebSocket、gRPC和Chunked一次讲清楚.html)。这次假定服务端已经选了 SSE，专门看浏览器收到响应后，怎样把字节还原成一条条消息。

## 修好乱码，为什么 JSON 还会报错？

给刚才的代码加一个参数，让解码器知道后面还有字节。

```js
const utf8 = new TextDecoder()
console.log(utf8.decode(bytes.slice(0, 1), { stream: true })) // 空字符串
console.log(utf8.decode(bytes.slice(1), { stream: true }))    // 你
console.log(utf8.decode())                                  // 流结束，取出剩余结果
```

同一条响应要复用同一个解码器。按 [Encoding 标准](https://encoding.spec.whatwg.org/#interface-textdecoder)，最后一次调用要结束流式模式。实际接入 `fetch` 时，我会用 [TextDecoderStream](https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Fetch#streaming_the_response_body) 接手这一步。

现在中文正常了。假设服务端发了两条 SSE 消息，浏览器解码后却分三次读到下面的文本。为了看清换行，我把每段写成了字符串。

```text
'data: {"del'
'ta":"你好"}\r\n\r'
'\ndata: {"delta":"！"}\n\n'
```

第一段连字段名都没读完。第二段补齐了 JSON，恰好停在 `\r`。第三段开头的 `\n` 和它组成一对换行符，后面还跟着一整条新消息。

这里有两个独立的问题。**解码器负责拼出字符，SSE 解析器负责拼出事件。** 如果每读一段就调用 `JSON.parse`，能不能成功就取决于浏览器恰好从哪里切开了响应。

## 按行读，等空行再交给业务

[HTML 标准的事件流解析规则](https://html.spec.whatwg.org/multipage/server-sent-events.html#event-stream-interpretation)里，有几处很容易漏掉。

- 行尾可以是 `\n`、`\r` 或 `\r\n`。最后一种只算一次换行，即使两个字符分两次到达。
- 同一事件里的多行 `data` 要用换行符连接。字段冒号后最多去掉一个普通空格，随手 `trim()` 可能删掉正文缩进。
- 空行触发事件。连接关闭时，缺少最后一个空行的事件要丢弃。

下面的接口只关心 `data`。用 `line` 存当前行，用 `rows` 存当前事件里的数据行。遇到 `\r` 就立刻处理这一行，再记住要跳过紧随其后的一个 `\n`。这样即使服务端只用 `\r` 分行，也不用等下一批数据才显示消息。

```js
async function* readData(body) {
  let line = ''
  let rows = []
  let afterCR = false

  for await (const text of body.pipeThrough(new TextDecoderStream())) {
    for (const ch of text) {
      if (afterCR && ch === '\n') {
        afterCR = false
        continue
      }
      afterCR = ch === '\r'
      if (!afterCR && ch !== '\n') {
        line += ch
        continue
      }

      if (line === '') {
        if (rows.length) yield rows.join('\n')
        rows = []
      } else if (line === 'data') {
        rows.push('')
      } else if (line.startsWith('data:')) {
        rows.push(line.slice(5).replace(/^ /, ''))
      }
      line = ''
    }
  }
  // 到达流末尾时，尚未遇到空行的内容留在这里丢弃。
}
```

这里的 `rows.length` 很有用。一个只有心跳注释的事件没有数据行，应该跳过。一条 `data:` 加空行则会产生一条值为空字符串的消息。

## 聊天窗口什么时候可以显示「已完成」？

假设前后端约定，普通事件的内容是带有 `delta` 字段的 JSON，最后单独发一条 `data: [DONE]`。这个标记属于当前接口，SSE 协议本身没有规定它。

```js
async function renderReply(response, append) {
  const type = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()
  if (!response.ok || !response.body || type !== 'text/event-stream') {
    throw new Error(`无法读取事件流，HTTP ${response.status}，类型 ${type}`)
  }
  for await (const data of readData(response.body)) {
    if (data === '[DONE]') return
    const { delta } = JSON.parse(data)
    if (typeof delta !== 'string') throw new Error('缺少文本增量')
    append(delta)
  }
  throw new Error('回复中断，未收到结束标记')
}

// 接入时可这样调用
// await renderReply(await fetch('/chat/stream'), text => output.append(text))
```

只有函数正常返回，页面才标记这轮回复已完成。网络报错、JSON 不完整或缺少结束标记时，保留已经显示的内容，提示用户回复中断。用户主动点了「停止」，则单独显示「已停止」。

## 一条回复，试遍每一个切点

把上面的 `readData` 和 `renderReply` 放进控制台，然后运行这个小测试。数据里故意混用了三种换行，还把第一条 JSON 拆成两行 `data`。

```js
const input = new TextEncoder().encode(
  ': ping\r\ndata: {"delta":\r\ndata: "你好"}\r\n\r\n' +
  'data: {"delta":"🌊"}\r\rdata: [DONE]\n\n'
)

async function replay(chunks) {
  const body = new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(chunk)
      controller.close()
    }
  })
  const response = new Response(body, {
    headers: { 'Content-Type': 'text/event-stream; charset=utf-8' }
  })
  const received = []
  await renderReply(response, text => received.push(text))
  if (JSON.stringify(received) !== '["你好","🌊"]') {
    throw new Error(JSON.stringify(received))
  }
}

for (let i = 1; i < input.length; i++) {
  await replay([input.slice(0, i), input.slice(i)])
}
await replay([input])
await replay(Array.from(input, byte => Uint8Array.of(byte)))
console.log(input.length + 1, '种分块方式全部通过')
```

这条测试流共 82 字节。我在 Chrome 159 和 Node.js 26 里分别跑过这 83 种情况，包括 81 个单切点、整条发送和逐字节发送。两边收到的都是 `["你好","🌊"]`。再任选两个不同切点，把输入分成三段，3,240 种组合也都通过了。

再做一个反向实验，执行 `await replay([input.slice(0, -1)])`。只少了最后一个换行，肉眼看 `[DONE]` 还在，页面却应该提示中断。这个例子能检查出「连接一关就当成功」的错误。

这段实现适合只消费 `data` 的短消息接口。若服务端用 `event` 区分错误和正文，或需要按 `id` 断线续传，就要额外解析对应字段并实现相应的处理逻辑。长连接还应限制单行和单个事件的大小。做普通的 GET 订阅时，也可以直接用浏览器的 [EventSource](https://html.spec.whatwg.org/multipage/server-sent-events.html#the-eventsource-interface)，把分行和重连交给它。
