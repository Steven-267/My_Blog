---
slug: "rpc-framework"
title: "How would you design an RPC framework?"
description: "Follow one Java method call through a proxy, service discovery, serialization, load balancing and the network, all the way back to the caller."
---

## What does RPC buy us?

When you order a bowl of malatang, you tell the server what you want and wait for your food. You can do that without knowing where the kitchen is or how the chef prepares the broth.

A **remote procedure call (RPC)** works much the same way.

* You are the client.
* The restaurant is the server.
* The kitchen keeps its implementation details to itself.
* You place an order through a familiar interface. The work happens elsewhere and the result comes back to you.

> RPC lets you invoke a service on another machine with the syntax of a local function call.

## What is the interviewer looking for?

You probably won't be asked to build the next Apache Dubbo in an interview. Can you trace the life of a call? What can go wrong during registration, invocation and the return trip? Can you divide the system into components and explain how they work together?

## Six components of a small RPC framework

Think of the call as a package that needs to reach the right kitchen.

| Component | Analogy | Responsibility |
| --- | --- | --- |
| Service registry | Address directory | Store each service's IP address and port. |
| Client proxy | Drop-off counter | Accept the order through a local interface. |
| Transport | Courier | Deliver the packaged call to the server. |
| Codec | Packing and unpacking | Convert objects into bytes and back again. |
| Load balancer | Choosing a chef | Select one of the running instances. |
| Server handler | Kitchen | Execute the requested method. |

## Building the call path

### 1. Agree on an interface

Both sides need to agree on what a valid order looks like. Here is the contract for our user lookup.

```java
public interface UserService {
    User getUserById(Long id);
}
```

### 2. Register the service

We can use Nacos or ZooKeeper as a directory. At startup, a service registers an endpoint such as `192.168.1.10:8001`. The client looks up the list of available instances before making a call.

### 3. Put a proxy in front of the network

A JDK dynamic proxy gives the caller a familiar interface.

```java
UserService userService = RpcClient.getProxy(UserService.class);
userService.getUserById(1L); // This local-looking call sends a remote request.
```

When you call `getUserById`, the proxy builds an RPC request object, serializes it into bytes, sends the bytes over the network and waits for a response.

### 4. Serialize the request

A Java object lives inside the JVM. To send it across a network, we need a representation that both sides understand.

* Protobuf is a compact binary format.
* JSON is easy to inspect and typically slower to process.
* Kryo can be faster than Java's built-in serialization.

```java
byte[] data = serializer.serialize(request);
Request req = serializer.deserialize(data, Request.class);
```

### 5. Send the bytes

The client opens a connection with Netty or a socket. The server listens on a port. Here is the client side in pseudocode.

```java
Socket socket = new Socket(serverIp, port);
socket.getOutputStream().write(data);
```

The server reads the incoming bytes, decodes the request, executes the method and writes back the result.

### 6. Define a wire format

A simple RPC frame could look like this.

```text
+-----------------+-------------+---------------------+---------+
| Magic (4 bytes) | Type (1 B)  | Request ID (8 bytes)| Payload |
+-----------------+-------------+---------------------+---------+
```

A known layout makes packets easier to inspect, extend and parse. For a byte stream, the decoder will also need a way to find the end of the payload.

### 7. Choose an instance

Suppose the directory returns three addresses.

* `192.168.1.10:8001`
* `192.168.1.11:8001`
* `192.168.1.12:8001`

You could pick one at random, rotate through them in order, or use consistent hashing to keep related requests together. Here is a minimal round-robin example.

```java
public class RoundRobinLoadBalancer {
    private AtomicInteger index = new AtomicInteger(0);

    public String select(List<String> servers) {
        return servers.get(index.getAndIncrement() % servers.size());
    }
}
```

## Trace one call from start to finish

1. The application calls `userService.getUserById(1L)` on the proxy.
2. The proxy packages the call in a `Request` object.
3. Protobuf serializes the request.
4. A Netty client sends the bytes.
5. The server reads and decodes the message.
6. The handler finds the target method and invokes it.
7. The server serializes the result and sends it back.
8. The client deserializes the response and returns a `User` object.
