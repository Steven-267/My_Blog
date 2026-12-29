---
slug: "push-or-pull-message-queues"
title: "Should a message queue push or pull?"
description: "Compare push and pull delivery in Kafka, RocketMQ, RabbitMQ and Redis Streams, then choose a model for payment alerts and batch refunds."
---

## Why this choice matters

An interviewer asking about push and pull usually wants to know two things. How well do you understand the delivery path? Can you pick a model that fits a particular workload?

“Kafka pulls and RabbitMQ pushes” is a useful starting point. To design a consumer, we also need to know who sets the pace, how each model fails, which workloads suit each one, and how to control the flow of messages.

## Think of a restaurant

With **push** delivery, the server brings dishes to your table. With **pull** delivery, you go to the buffet and decide how much to take.

| Model | Who initiates delivery? | Who sets the pace? | Overload risk | Latency |
| --- | --- | --- | --- | --- |
| Push | Broker | Mainly the broker, subject to flow control | Higher without limits | Usually low |
| Pull | Consumer | Consumer | Lower with sensible batch sizes | Depends on polling |

## How push delivery works

The producer publishes a message to the broker. The broker delivers it to a subscribed consumer, which handles incoming messages through a callback.

### Advantages

* **Low latency.** The broker can forward a message as soon as it arrives. This works well for time-sensitive notifications.
* **Simple consumer code.** Subscribe once and let the callback handle deliveries.

### Trade-offs

* A broker that sends faster than a consumer can process may overwhelm it.
* Rate limiting and backpressure need explicit attention.
* Network congestion can put messages at risk if delivery and acknowledgment failures are handled poorly.

RabbitMQ commonly uses this subscription model. An application might process each delivery in a callback such as `handleMessage()`.

## How pull delivery works

The consumer asks the broker for messages. It can decide how often to poll and how many records to fetch at a time.

### Advantages

* **Control over pacing.** The consumer can slow down when it is busy.
* **Efficient batches.** It can fetch N records and process them together.
* **Straightforward throttling and retries.** The consumer decides when to ask for more work.

### Trade-offs

* A consumer that polls once a second may wait nearly a second to notice a new message.
* The implementation needs to manage polling state, offsets and recovery.

Kafka and RocketMQ both use pull-based delivery under the hood in common client configurations.

## Which workloads fit each model?

| Workload | Model | Reason |
| --- | --- | --- |
| Time-sensitive texts or notifications | Push | Messages arrive promptly. |
| Rate-limited or complex processing | Pull | Consumers can adjust their pace to available capacity. |
| Batch jobs and log analysis | Pull | Fetching batches improves throughput. |
| User event listeners in RabbitMQ | Push | A callback is easy to wire up. |
| Recovery and dead-letter processing | Pull | Explicit offset management gives the consumer flexibility. |

## What common queues do

| Product | Model | How it works |
| --- | --- | --- |
| Kafka | Pull | The consumer calls `consumer.poll()`. |
| RocketMQ | Pull | Some clients offer push-style callbacks backed by polling. |
| RabbitMQ | Push | Subscribed consumers receive deliveries through callbacks. |
| Redis Streams | Blocking pull | `XREAD BLOCK` waits for data and behaves much like a listener. |

## Two design examples

### Send a text when a payment succeeds

I'd choose **push**. The customer expects a message shortly after payment. A callback can trigger the text as soon as the event arrives.

### Review refunds in batches

I'd choose **pull**. A job running once an hour can fetch 1,000 refund requests at a time and write them to the database in a batch.

## Keeping a push consumer healthy

| Problem | Response |
| --- | --- |
| Slow processing and a growing backlog | Monitor consumption rates and move repeatedly failing messages to a dead-letter queue. |
| Failed deliveries | Add acknowledgments and retries. |
| A backlog exhausts memory | Use bounded buffers, partition the work and limit the delivery rate. |

## How I would explain the choice in an interview

> Push suits time-sensitive events such as payment alerts, though the consumer needs protection against bursts. Pull works well for log processing and other batch jobs because the consumer can control the pace. Kafka and RocketMQ put polling and offsets in the client's hands. RabbitMQ subscriptions make event listeners easy to build. For a workload where predictable throughput matters, I'd start with pull, rate limiting and acknowledgments.

My rule of thumb is to weigh the cost of waiting for the next poll against the cost of handling a burst. That trade-off usually tells you which model to try first.
