---
slug: mmr
title: "What if the top three search results all come from one document?"
description: "Three versions of the same upload warning crowd out two useful steps for handling a timeout. Use six passages and a short Python script to see how MMR reranks the candidates."
---

Imagine uploading a spreadsheet. The page waits for a long time and finally says “Request timed out.” You ask the knowledge base whether uploading the file again will import the data twice.

The retriever finds three passages. The first warns that a retry may cause a duplicate import. The second warns that retrying may import duplicate data. The third adds that large files carry the same risk.

I still don’t know whether I should click Retry.

## Start with the candidate list

I wrote six sample passages. The letter in each ID identifies its source. A1, A2 and A3 all come from an import FAQ. B1 covers request IDs, C1 explains task status, and D1 comes from the notification service documentation. Suppose the model answering the question has room for only three passages.

We have two decisions to make. First, retrieve a pool of candidates based on their relevance to the question. Then choose three from the pool, aiming for each to contribute something new.

[Maximal marginal relevance (MMR)](https://www.cs.cmu.edu/afs/cs/Web/People/jgc/publication/MMR_DiversityBased_Reranking_SIGIR_1998.pdf), proposed by Carbonell and Goldstein, handles that second decision. It picks one passage at a time and recalculates scores for the remaining candidates after each selection.

```text
Score = λ × similarity to the query − (1 − λ) × highest similarity to any selected passage
```

Why use the highest similarity? Suppose we’ve already selected a warning about duplicate imports and instructions for checking the status. Now we see a nearly identical warning. Even though it has little in common with the status instructions, its resemblance to the first passage is enough to warrant a penalty.

## Run the six passages through the algorithm

To keep the arithmetic easy to check by hand, I separated the terms with spaces. Similarity is the size of the intersection of two term sets divided by the size of their union. We ignore word order and repeated occurrences. A1, for example, contains all six query terms plus “may”, giving it a score of `6 / 7`.

Run the following code with Python 3. It initially sorts candidates by descending relevance and breaks ties by ID. During reranking, ties follow the existing candidate order.

```python
query = set("file upload timeout retry duplicate import".split())
texts = {
    "A1": "file upload timeout retry may duplicate import",
    "A2": "file upload timeout retry may duplicate import data",
    "A3": "large file upload timeout retry may duplicate import",
    "B1": "file upload retry reuse request-ID avoid duplicate import",
    "C1": "file upload timeout first check import status",
    "D1": "retry send notification has interval limit",
}
words = {key: set(s.split()) for key, s in texts.items()}

def similarity(a, b):
    return len(a & b) / len(a | b)

relevance = {k: similarity(query, w) for k, w in words.items()}
ranked = sorted(words, key=lambda k: (-relevance[k], k))

def mmr(candidates, weight, k=3):
    pool = list(candidates)
    chosen = []
    for _ in range(min(k, len(pool))):
        def score(key):
            duplicate = max(
                (similarity(words[key], words[prev]) for prev in chosen),
                default=0
            )
            return weight * relevance[key] - (1 - weight) * duplicate
        best = max(pool, key=score)
        chosen.append(best)
        pool.remove(best)
    return chosen

print("Top three by relevance", ranked[:3])
print("Three of six", mmr(ranked, 0.6))
print("Three of three", mmr(ranked[:3], 0.6))
print("Lower relevance weight", mmr(ranked, 0.2))
```

## Why did B1 move into second place?

In the first round there are no selected passages, so the duplication penalty is zero. With `λ = 0.6`, A1 wins on relevance. Here are the leading candidates in round two, rounded to three decimal places.

| Candidate | Similarity to query | Similarity to A1 | Round two score |
| --- | ---: | ---: | ---: |
| A2 | 0.750 | 0.875 | 0.100 |
| A3 | 0.750 | 0.875 | 0.100 |
| B1 | 0.556 | 0.500 | 0.133 |
| C1 | 0.444 | 0.400 | 0.107 |

B1 shares only five terms with the question, but it adds a crucial instruction. Reuse the request ID when retrying. In round three, B1 also counts toward the duplication penalty. C1 still makes the cut because it adds the step of checking the task status first.

| Experiment | Selected passages |
| --- | --- |
| First three by similarity | A1, A2, A3 |
| Three of six, λ = 0.6 | A1, B1, C1 |
| Rerank only the first three, λ = 0.6 | A1, A2, A3 |
| Three of six, λ lowered to 0.2 | A1, D1, C1 |

The last two rows are the interesting ones. With only three candidates, reranking can never recover the passage about request IDs. Lower the relevance weight too far and D1, about notification retries, pushes B1 out. Both runs with six candidates cover three sources, yet the lower weight loses a genuinely useful instruction.

## Apply this to your own knowledge base

When I see a problem like this, I first print the three passages sent to the model alongside the original candidate list. Did the pool contain the instructions about task status and request IDs? If either is missing, investigate the initial retrieval. If both are present, try reranking and track how many of the steps needed for each question survive.

This script uses exact term overlap to judge similarity. Switch to vector scores and you’ll need to validate the weight again. The algorithm also ignores the source letters, so it offers no guarantee of one passage per document. If you need a hard limit, set a separate cap by document ID. But if two sections of the same manual cover checking status and retrying respectively, forcing the system to keep only one section would lose a step all over again.
