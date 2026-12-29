---
slug: "agent-memory-design"
title: "Designing agent memory within a token budget"
description: "Keep the current task moving, retain reliable facts across sessions and decide when to summarize, structure or retrieve past conversations."
---

Sooner or later, anyone building an agent runs into the same question.

**How did the system remember what the user said a moment ago and then forget it so quickly?**

I'd start by looking at how the application manages memory. A demo that lasts a few turns rarely exposes the problem. Once people use the application for real work, they expect continuity.

- Pick up where we left off.
- Remember my preferences.
- Keep track of facts we've already confirmed.
- Spare me the trouble of repeating the background every turn.

At that point, memory shapes the entire experience.

## Two kinds of memory

I divide agent memory into two categories. Short-term memory carries a task forward. Long-term memory preserves useful information between sessions.

## 1. Short-term memory keeps the current task moving

Short-term memory keeps the agent oriented within the conversation. It usually includes the following.

- The last few exchanges
- The current task status
- Results returned by tools
- Drafts and intermediate conclusions

These items matter to the task at hand, have a short lifetime and may go stale quickly.

In LangGraph, I'd put this information in `state`. A service implementing its own workflow might keep it in memory or Redis.

## 2. Long-term memory preserves facts across sessions

When the conversation ends, what will still be useful next time?

- A user profile
- Identity information
- Confirmed preferences
- Business facts that everyone has agreed on
- Rules of thumb that apply to recurring tasks

Extract these facts from the temporary context, give them a structure and save them in a database or knowledge store. When the next session starts, use the user ID, current context and question to retrieve the most relevant facts.

## Why the whole conversation doesn't belong in every request

An early design often goes something like this. “The model has a context window. Let's send the entire history.”

It works for a while. Then token costs rise, responses slow down and the extra noise makes important details harder to find.

The goal is to **bring back the most useful information at the moment it matters**.

## A layered approach

### Keep the last few turns verbatim

Recent exchanges are usually the most relevant to the next reply. They can often go straight into the context window.

### Summarize earlier exchanges

As a conversation grows, compress the earlier part into a summary of key conclusions, confirmed facts and unfinished work.

### Give lasting facts a structure

A user's preferred writing style, the company that owns an account and business parameters that someone has confirmed all make good fields. The application can then read them directly without searching through paragraphs of chat.

### Retrieve on demand

Match long-term memories to the current question and bring back only the most relevant entries. This is the same idea behind retrieval-augmented generation (RAG).

## Short-term memory mistakes

### 1. Appending every past message

The immediate problem is a ballooning context window. Over time, old information can also distort the agent's judgment about what's happening now.

### 2. Mixing task state with conversation history

A stream containing user messages, tool output, approval status and draft text quickly gets hard to maintain. I'd manage four collections separately.

- Conversation history
- Tool results
- Task state
- User facts

## Long-term memory mistakes

### 1. Saving everything

Treating every conversation as permanent memory quickly fills storage with material that has little reuse value. Stable preferences, confirmed facts and frequently applied rules are worth keeping. Most casual remarks can expire.

### 2. Skipping structured extraction

Saving raw text is easy at first. Finding and applying the right detail later is harder. For example, an application can reliably honor a preference for a dark interface when that preference has its own field.

### 3. Retrieving without filters

Without filters for user ID, business context and time range, the system can retrieve stale information that belongs to a different situation. A confident but misplaced memory can be more damaging than forgetting something.

## Working within the token limit

I combine several techniques.

- Keep the last `n` turns.
- Summarize older history.
- Store reusable information as embeddings or structured fields.
- Retrieve it when needed.

Over time, stable knowledge and capabilities can become skills, profiles, rules and dedicated memory stores. At the start of a conversation, the application can draw on these organized units directly instead of searching a long transcript from scratch.

## A backend engineer's view

I think of the implementation as three layers.

```text
Live context → Compressed summaries → Long-term memory retrieval
```

Each layer answers a different question.

1. What must the agent know on this turn?
2. How can we preserve earlier work at a reasonable cost?
3. Which facts will still matter in later sessions?

Separating those responsibilities makes the system easier to inspect, control and extend.

## What people notice

A well-designed memory system can make an agent feel much more capable. Few users will know which model version is running. They will notice whether the agent remembers who they are, picks up where they left off and avoids asking questions they've already answered.

**Short-term memory keeps a task moving. Long-term memory connects sessions. Token limits make compression and selective retrieval essential.**

An agent becomes a useful long-term collaborator when it saves the right facts, can find them again and has room to use them in context.
