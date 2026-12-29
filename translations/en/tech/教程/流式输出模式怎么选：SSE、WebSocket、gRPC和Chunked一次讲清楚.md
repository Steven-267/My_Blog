---
slug: "streaming-sse-websocket-grpc-chunked"
title: "Choosing between SSE, WebSocket, gRPC and chunked HTTP"
description: "Separate transport, event size and buffering when streaming model responses, live logs or chat messages. Includes a Spring SseEmitter example."
---

Whether you're building a language model API, a live log viewer or a chat service, you'll eventually need to think about streaming.

“Send the data as it's generated” is a good first approximation. To implement it, you need to make three separate decisions.

- How will the data travel?
- How much will you send at a time?
- Where is data buffered, and when will it be flushed?

Keeping those questions separate makes it easier to choose an approach.

![The three layers of streaming, covering transport, output granularity and buffering](/My_Blog/assets/images/streaming/streaming-layers.en.svg)

## What streaming does

**A server sends data as it becomes available and the client processes each part as it arrives.** That reduces the wait for the first byte and makes an interface feel more responsive.

A language model often feels more capable as soon as its interface starts streaming. The answer may be identical. The user simply gets feedback sooner.

## Layer 1. Choose a transport

### 1. Chunked HTTP

HTTP/1.1 chunked transfer encoding lets a server send a response in pieces that a client can process incrementally.

- It works within HTTP.
- Implementation costs are relatively low.
- It suits ordinary endpoints, long text responses and downloads.

If the goal is to deliver a long response progressively, an HTTP stream may be all you need.

### 2. Server-Sent Events

Server-Sent Events (SSE) are a common choice for browser-based language model interfaces.

- The server pushes events in one direction.
- Browsers make subscriptions straightforward.
- Text can appear on screen as it becomes available.

Many typewriter-style interfaces use SSE with individual tokens or short chunks of text. It's usually where I'd start for a model response on a web page.

### 3. WebSocket

WebSocket supports **real-time communication in both directions**. That makes it useful for chat, collaborative editing, voice streams and live control panels.

If the client needs to keep sending commands, acknowledgments or state changes while the server is sending updates, WebSocket often fits the interaction well.

### 4. gRPC streaming

For high-performance streams between services, consider gRPC streaming. It works well for frequent internal updates, low-latency data feeds and bidirectional stream processing.

You'll often find it in backend and infrastructure code, while SSE and WebSocket are common choices at the browser boundary.

## Layer 2. Decide how much to send

Saying “we need streaming” leaves one important question open. **What is the unit of delivery?** Four choices come up frequently.

### One token

Sending each token as it arrives makes the typing effect very visible. It also creates more events, raises network and rendering overhead, and forces both server and client to process updates more frequently.

### A small chunk

Accumulate a short piece of text and then send it. This is often the best balance in my experience. It feels responsive, keeps throughput steadier and reduces bursts of tiny events.

### One line

A natural unit for logs and terminal programs is a complete line. Emit a line whenever it becomes available.

### One message

Send one complete event at a time. A structured workflow might produce these events.

- Task started
- Retrieval completed
- Tool call succeeded
- Final answer generated

In this case the meaning of each event matters more than the typing effect.

## Layer 3. Check the buffers

**Calling `send` in your application doesn't guarantee that the client immediately receives the data.** Buffers anywhere along the path can change the experience.

### Unbuffered output

Send data as soon as possible. This minimizes waiting at the cost of more system calls.

### Line buffering

Flush on a newline. It works well for logs and command-line output.

### Full or block buffering

Send when a buffer fills or when the application explicitly flushes it. Throughput can improve, but users wait longer for the next update.

If a streaming endpoint appears to return its whole response at once, inspect the buffers along the path before changing protocols.

## Defaults for common workloads

![Suggested streaming approaches for model replies, real-time interaction, microservices and logs](/My_Blog/assets/images/streaming/streaming-defaults.en.svg)

- For model responses on a web page, start with **SSE**.
- For two-way real-time interaction, start with **WebSocket**.
- For high-performance streams between microservices, consider **gRPC streaming**.
- For terminal logs or command-line output, check **buffering and flush behavior**.

## Two common approaches in Java

Spring offers two straightforward starting points.

### 1. SSE

To display generated text in a browser, a common option is `SseEmitter`.

```java
@GetMapping(path = "/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
public SseEmitter stream() {
    SseEmitter emitter = new SseEmitter(0L);

    Executors.newSingleThreadExecutor().submit(() -> {
        try {
            emitter.send(SseEmitter.event().name("message").data("First chunk"));
            emitter.send(SseEmitter.event().name("message").data("Second chunk"));
            emitter.send(SseEmitter.event().name("message").data("Third chunk"));
            emitter.complete();
        } catch (IOException e) {
            emitter.completeWithError(e);
        }
    });

    return emitter;
}
```

The server sends three separate events as part of one response. This small example illustrates the delivery pattern. In an application, use a managed executor and an appropriate timeout.

### 2. WebSocket

WebSocket is a natural choice when the browser also sends control messages in real time, several people collaborate in one room or state must stay synchronized in both directions.

## Why language model interfaces often use SSE

Browsers support SSE well, frontend integration is straightforward and the primary flow of a model answer is usually one-way. SSE works equally well for progressive display of tiny fragments and short passages.

That's why **I'd try SSE first for a language model's browser response**. It's a particularly simple fit when the main task is sending generated text to a page.

## Three production pitfalls

### 1. A proxy buffers the response

The application may already be sending incremental updates while a gateway, proxy or Nginx buffers them. From the server's perspective the stream is active. From the user's perspective everything arrives at once. Inspect the whole path.

### 2. The frontend waits for the complete response

The client must read the stream incrementally. If it waits for a complete response body before processing anything, the user loses the benefit of streaming.

### 3. Tiny events make the page jitter

Sending every token separately can trigger excessive event handling, frequent repaints and extra network traffic. Combining tokens into short chunks often produces smoother results.

## A quick way to remember the choices

| Layer | Options |
| --- | --- |
| Transport | Chunked HTTP, SSE, WebSocket, gRPC streaming |
| Unit of output | Token, chunk, line, message |
| Buffering | Unbuffered, line buffered, fully or block buffered |

Streaming is a trade-off across all three layers. For a typical language model answer in a browser, my starting point is **SSE with tokens or short chunks**. Then I'd check when the buffers flush and when the page actually renders the first update.
