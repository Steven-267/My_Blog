---
slug: "rag-evaluation-langsmith-ragas"
title: "Testing RAG before launch with LangSmith and Ragas"
description: "Distinguish retrieval failures from unsupported answers, compare versions with a fixed evaluation set and track hallucinations in production."
---

Early in a retrieval-augmented generation (RAG) project, teams usually ask whether retrieval is connected, the model answers and the page works end to end.

Near launch, the questions change.

- Is the answer correct?
- Has the model invented anything?
- Did a new prompt or chunking strategy improve the system or make it worse?

If we can't answer those questions, I'd hold off on shipping. A working vector database still leaves us with the job of evaluating and monitoring the system.

## Two ways a RAG answer can go wrong

### Retrieval misses the evidence and the model answers anyway

The first failure happens during retrieval. The application never fetches the relevant material. Instead of admitting that it lacks evidence, the model completes the answer from what sounds plausible.

### Retrieval finds the evidence and the summary drifts

This failure can be harder to spot. The answer is in the context, yet poor ranking, unrelated passages or weak prompt constraints steer generation away from it.

Separating the two failures matters because they call for different fixes.

## Without a test set, improvements are hard to prove

There's always more tuning to do. Change the chunk size, try another embedding model, add a reranker or rewrite the prompt. Without a fixed evaluation set, each change can feel like progress while nobody can say exactly what improved.

I start with representative examples containing four pieces of information.

- The user's question
- A reference answer
- The key facts retrieval should find
- Whether “I don't know” is an acceptable response

Coverage of real cases matters more than sheer volume in the first set.

## LangSmith as an experiment platform

Teams already using LangChain or LangGraph will find LangSmith a natural fit. I use it to **manage datasets, run experiments, compare versions and inspect traces**.

Typical tasks include the following.

- Turn test questions into a dataset.
- Run different versions of the RAG workflow.
- Compare prompts, chunking strategies and rerankers.
- Replay examples captured from production.

Think of an exam where you write the questions, each version of the system sits the exam, and you choose the grading rules. The value for an engineering team is a repeatable comparison.

## Ragas provides metrics for RAG

Ragas offers ways to score several aspects of the result. I pay particular attention to three questions.

### Faithfulness

**Can you derive the claims in the answer from the supplied context?**

This helps expose invented details.

### Answer relevance

**Does the answer address the user's question?**

A response can be long and fluent while completely missing the point.

### Context relevance

**Does the retrieved material actually relate to the question?**

This helps narrow down whether the failure started in retrieval or generation.

## How I combine the tools

For a real project, I'd use a labeled dataset built around the business, manage experiments and replays in LangSmith, and score the outputs with Ragas or custom evaluators.

Generic metrics rarely capture all the details of a particular business. Manual checks alone are difficult to sustain at scale. Combining both gives us a practical process.

```text
Domain examples + Repeatable experiments + Automated scoring + Human spot checks
```

## Four ways to reduce hallucinations

### 1. Improve retrieval first

This step is easy to underestimate. It includes document cleanup, sensible chunking, deduplication, richer metadata, hybrid retrieval and reranking.

Many apparently invented answers start with an application that never supplied the model with the evidence it needed.

### 2. Tighten the generation rules

Tell the model to answer only from the retrieved evidence, admit when the evidence is missing and avoid adding unsupported facts.

These instructions have limits, but they can reduce the tendency to give a confident answer after a retrieval miss.

### 3. Include citations in the output

Where possible, attach the supporting excerpt, source title or section to the answer. Besides helping readers assess the response, citations make it easier to debug incidents, audit decisions and check whether a source supports a claim.

Teams often find out how much traceability matters only after a production incident.

### 4. Add checks for high-risk situations

Finance, health care, contracts and customer complaints may need rule-based fallbacks, fact checking, classification of sensitive content and human review.

For a high-impact decision, build in an independent check before acting on a single generated response.

## What I would put on a dashboard

- Recall@K and Hit@K
- Final answer accuracy
- Hallucination rate
- Output format validity
- Average response latency
- Token cost

Fluency can be misleading. A version that produces polished answers may still cost too much, respond too slowly, break the output format or handle rare cases unsafely.

## What makes RAG ready to ship?

I want to be able to **verify answers, compare versions and trace a failure back to its source**.

Four investments make that possible.

1. A stable evaluation set
2. A repeatable way to compare versions
3. Automated scoring
4. Separate controls for each source of hallucination

With those in place, a team can judge whether a change actually helps before sending it to users.
