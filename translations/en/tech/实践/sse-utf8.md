---
slug: sse-utf8
title: "Reading UTF-8 across server-sent event chunks"
description: "Split one chat reply at different byte offsets to reproduce garbled Chinese text, JSON errors and missing endings. Test the reader without a server."
---

The chat window should show “你好” (“hello”), but every so often you get `���好`. Where would you look first?

Before changing the server’s character encoding, open a browser console and paste these four lines. The whole experiment runs without a network request.

```js
const bytes = new TextEncoder().encode('你')
const decoder = new TextDecoder()
console.log([...bytes]) // [228, 189, 160]
console.log(decoder.decode(bytes.slice(0, 1)) + decoder.decode(bytes.slice(1))) // ���
```

The UTF-8 encoding of “你” takes three bytes, `E4 BD A0` in hexadecimal. The first chunk contains only `E4`. The decoder assumes it has reached the end of the input and emits a replacement character for the incomplete sequence. Neither `BD` nor `A0` can start a sequence on its own, so decoding the second chunk adds two more replacement characters.

In [an earlier post on choosing a streaming protocol](./streaming-sse-websocket-grpc-chunked.html), I compared the options. Here we’ll assume the server uses server-sent events (SSE) and focus on how the browser turns the response bytes back into messages.

## Why can JSON still fail after the text looks right?

Add an option to tell the decoder that more bytes are coming.

```js
const utf8 = new TextDecoder()
console.log(utf8.decode(bytes.slice(0, 1), { stream: true })) // Empty string
console.log(utf8.decode(bytes.slice(1), { stream: true }))    // 你
console.log(utf8.decode())                                  // Flush the decoder at end of stream
```

Reuse the same decoder throughout a response. The [Encoding Standard](https://encoding.spec.whatwg.org/#interface-textdecoder) calls for a final decode that ends streaming mode. When working with `fetch`, I use [TextDecoderStream](https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Fetch#streaming_the_response_body) to handle that step.

Now the Chinese characters come through intact. Suppose the server sends two SSE messages, and the browser reads the decoded text in three chunks. I’ve written each chunk as a string to make the line endings visible.

```text
'data: {"del'
'ta":"你好"}\r\n\r'
'\ndata: {"delta":"！"}\n\n'
```

The first chunk cuts off halfway through a field name. The second completes the JSON and ends on `\r`. The `\n` at the start of the third chunk completes that line ending, and a whole new message follows.

These are two separate jobs. **The decoder assembles characters. The SSE parser assembles events.** Call `JSON.parse` on every chunk, and success depends on where the browser happened to split the response.

## Read by line and deliver the data on a blank line

A few details in the [HTML event stream parsing rules](https://html.spec.whatwg.org/multipage/server-sent-events.html#event-stream-interpretation) are easy to miss.

- A line can end in `\n`, `\r` or `\r\n`. The last pair counts as a single line ending even when its characters arrive in separate chunks.
- Join multiple `data` lines in an event with a newline. Remove at most one ordinary space after the field’s colon. A casual `trim()` can strip indentation from the payload.
- A blank line triggers dispatch. When the connection closes, discard any event still waiting for its final blank line.

The reader below cares only about `data`. It keeps the current line in `line` and the current event’s data lines in `rows`. On `\r`, it processes the line immediately and remembers to skip a single `\n` if that’s the next character. Even a server that uses only `\r` can deliver a message without making the browser wait for more bytes.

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
  // At end of stream, discard data still waiting for a blank line.
}
```

The `rows.length` check does useful work here. An event containing only a heartbeat comment has no data lines, so we skip it. A single `data:` followed by a blank line produces a message whose value is the empty string.

## When can the chat window mark a reply complete?

Suppose our client and server agree that regular events contain JSON with a `delta` field and the last event is a standalone `data: [DONE]`. That marker belongs to this particular API. SSE itself leaves it up to the application.

```js
async function renderReply(response, append) {
  const type = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()
  if (!response.ok || !response.body || type !== 'text/event-stream') {
    throw new Error(`Cannot read the event stream. HTTP ${response.status}, content type ${type}`)
  }
  for await (const data of readData(response.body)) {
    if (data === '[DONE]') return
    const { delta } = JSON.parse(data)
    if (typeof delta !== 'string') throw new Error('Missing text delta')
    append(delta)
  }
  throw new Error('Reply interrupted. No end marker received.')
}

// Example call
// await renderReply(await fetch('/chat/stream'), text => output.append(text))
```

The page marks a reply complete only when the function returns normally. On a network error, incomplete JSON or a missing end marker, keep the text already on screen and tell the user the reply was interrupted. If they clicked Stop, show “Stopped” separately.

## One reply, every possible split point

Paste `readData` and `renderReply` into the console, then run this test. The input deliberately mixes all three line endings and splits the first JSON object across two `data` lines.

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
console.log(input.length + 1, 'chunking cases passed')
```

This stream contains 82 bytes. I ran all 83 cases in Chrome 159 and Node.js 26, covering the 81 possible single splits, the whole stream at once and one byte at a time. Both environments received `["你好","🌊"]` every time. I also tried every pair of distinct split points to make three chunks. All 3,240 combinations passed.

For a negative test, run `await replay([input.slice(0, -1)])`. Only the last newline is missing. You can still see `[DONE]` in the text, but the page should report an interrupted reply. This catches readers that treat any closed connection as a success.

This implementation suits short messages where the client only consumes `data`. If your server uses `event` to distinguish errors from content, or `id` to resume after a disconnect, parse those fields and implement the corresponding behavior too. For long-lived connections, limit both line and event sizes. For a regular GET subscription you can also let the browser’s [EventSource](https://html.spec.whatwg.org/multipage/server-sent-events.html#the-eventsource-interface) handle line parsing and reconnection.
