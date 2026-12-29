---
slug: "building-a-message-queue"
title: "Designing a message queue from scratch"
description: "From a successful payment to a warehouse notification, follow the producer, broker, consumer and registry through a small queue design."
---

## What is a message queue?

A message queue is a transfer point between the application that sends a message, the **producer**, and the application that receives it, the **consumer**.

Depending on its design, a queue can protect against message loss, preserve delivery order and let consumers process work later.

### What happens when a payment succeeds?

After you pay for an order on Taobao, several systems have work to do.

* A notification service sends you a text.
* The warehouse receives a shipping request.
* The merchant receives a billing record.

You can return to the order page before any of those tasks finish. The payment service publishes a single event and the other systems process it at their own pace.

```text
Payment service → "Payment succeeded" event → Downstream services
```

## Four design questions

If an interviewer asks you to design a message queue, start with these four components.

| Component | Job | Questions |
| --- | --- | --- |
| Producer | Publish messages | Did the send succeed? Could a retry create a duplicate? |
| Broker | Hold and route messages | Where do messages go? What happens on failure? What ordering is guaranteed? |
| Consumer | Process messages | How does delivery work? Can the same message be processed twice? |
| Registry | Locate services | Where are the instances and how do they find one another? |

## The message path

```
[Producer] →→→ [Broker] →→→ [Consumer]
                     ↑
                [Registry]
```

## Producer

The producer hands the message to the broker. It needs confirmation of delivery and a way to retry safely.

One implementation opens a TCP connection with Netty and waits for an acknowledgment (ACK) from the broker after sending. If the request times out, the producer retries. Because the broker may have accepted the first attempt before the ACK went missing, retries need a way to identify duplicates.

## Broker

Most of the queue's design decisions live here.

| Job | What the broker does |
| --- | --- |
| Receive | Accept incoming messages from producers. |
| Buffer | Put messages into an in-memory queue for fast temporary storage. |
| Persist | Write messages to disk so they can survive a power failure. |
| Distribute | Deliver messages to consumers. |
| Track progress | Record which messages each consumer group has processed. |

### How to store messages

A Kafka-inspired log layout might look like this.

```
/store/
   topicA/
        log-0001.data
        log-0002.data
   topicB/
```

* Append messages sequentially to `.data` files.
* Split each topic into partitions with separate storage.
* Use an in-memory queue such as `ConcurrentLinkedQueue` as a buffer.
* Flush writes to disk periodically.

Sequential writes make this fast. Appending to the end of a file avoids much of the cost of scattered writes. When you choose the flush interval, decide what level of durability a producer ACK promises.

## Consumer

A **pull** consumer periodically requests messages. With **push** delivery, the broker sends them to a subscribed consumer.

Either way, the system needs to remember where processing stopped. Each consumer group tracks an offset for each topic partition.

## Registry

Hard-coding broker addresses makes scaling awkward. A registry gives the system a discovery mechanism.

| Mechanism | What it does |
| --- | --- |
| Registration | Producers, brokers and consumers register at startup in this design. |
| Heartbeats | Each instance signals that it is still online. |
| Discovery | Producers retrieve a list of available brokers. |
| Possible implementations | Nacos, ZooKeeper, Eureka or etcd. |

## A simple protocol

We can define our own frame layout.

```text
| Magic | Version | Message type | Length | Payload |
| 4 B   | 1 B     | 1 B          | 4 B    | N bytes |
```

The message type can be `1` for publish, `2` for fetch, `3` for ACK and `4` for heartbeat. JSON and Protobuf are common choices for the payload.

## Failure and concurrency

### Prevent message loss

Write each message to an in-memory queue and a log. Send the producer an ACK only after the write meets the durability guarantee.

### Handle duplicate delivery

Assign each message a unique ID for deduplication. Persist consumer offsets in Redis or local storage so consumers can resume after a restart.

### Preserve order

Split a topic into partitions and guarantee ordering within each partition.

### Process messages concurrently

A simple approach assigns one worker thread to each partition. Partitions can make progress independently while each worker handles its own messages in sequence.

## How I would explain this in an interview

> I'd split the queue into a producer, broker, consumer and registry. The broker handles buffering, storage, forwarding, acknowledgments and offsets. I'd use Netty with a small custom protocol. Incoming messages go to a memory queue and a disk log. Consumers fetch by offset and use message IDs to handle duplicates. Ordering applies within each partition. A registry lets clients find brokers as instances come and go.

## A small demo project

```text
my-mq/
 net/           ← Netty transport
 store/         ← Disk persistence
 queue/         ← In-memory queues
 broker/        ← Message routing
 consumer/      ← Consumer client
 producer/      ← Producer client
 registry/      ← Simulated registry
```

## Matching the design to the goal

| Goal | Design choice |
| --- | --- |
| Protect against loss | An append-only log and explicit acknowledgments |
| Handle duplicates | Offsets and unique message IDs |
| Accept concurrent writes | Memory buffering and asynchronous disk writes |
| Stay available | Multiple brokers and service discovery |
