---
slug: gemini-prefix-cache
title: "Why a shorter prompt can cost more with prefix caching"
description: "Move one timestamp in a Gemini-style workflow, then try two ways of summarizing twelve rounds of tool results. Count what each request can reuse and where the cost advantage changes hands."
highlight: "How can one timestamp at the top of a prompt force a model to process an entire handbook again?"
---

Imagine a bookseller using an assistant to find a book. First she asks if it’s in stock, then checks two other branches and finally asks for more titles by the same author. After every lookup the assistant sends the model its selection rules, a description of the inventory API and the results so far. The model decides what to do next.

I like to put the current time near the top of a prompt. It helps me debug issues and tells the assistant how fresh the stock information is. That one line can also put an entire handbook beyond the reach of a prefix cache.

On May 19, 2026, Google [introduced Gemini 3.5 Flash at I/O](https://blog.google/innovation-and-ai/models-and-research/gemini-models/gemini-3-5/). One detail caught my eye as a backend developer. Google described how Salesforce carried context across subtasks in a sequence of tool calls. Once an answer takes twelve calls, measuring the last prompt alone misses eleven earlier opportunities to pay for the same material.

## Where does the match end?

Google’s [context caching guide](https://ai.google.dev/gemini-api/docs/caching?generate-content=true) describes implicit caching of matching prefixes. The order matters. Consider two consecutive requests.

```text
Turn 1   Time A  | Rules | Inventory API | Result 1
Turn 2   Time B  | Rules | Inventory API | Result 1 | Result 2
```

Read from left to right. The first difference occurs in the timestamp. Even though the next three sections match, they come too late to extend the common prefix. Move the timestamp to the end of each request and all three sections become candidates for reuse.

The API decides how to arrange system instructions, tool definitions and messages. This example considers the text layout an application can control. Reordering a few fields in a JSON object may leave the model’s input order unchanged.

## Four layouts over twelve turns

Each input unit in the experiment has a source, a version and a position. A piece of material keeps the same identifiers across turns. The handbook takes 2,048 units, each tool result adds 512 and the timestamp takes one. Assume a summary can compress earlier results into 128 units.

The first two layouts keep the full history and differ only in where the timestamp goes. The third keeps the two most recent results verbatim and rewrites a rolling summary of everything older. The fourth waits for three results to accumulate, then compresses them together before the next request.

Save this as `prefix.py` and run it with Python 3. It needs no API key.

```python
def block(name, version, size):
    return [(name, version, i) for i in range(size)]

def request(mode, t):
    guide = block("guide", 0, 2048)
    stamp = block("now", t, 1)
    cut = 0
    if mode == "rolling":
        cut = max(0, t - 1)
    if mode == "batch3":
        cut = t // 3 * 3
    history = block("summary", cut, 128) if cut else []
    for j in range(cut, t + 1):
        history.extend(block("result", j, 512))
    if mode == "front":
        return stamp + guide + history
    return guide + history + stamp

def lcp(a, b):
    for i, (x, y) in enumerate(zip(a, b)):
        if x != y:
            return i
    return min(len(a), len(b))

for mode in ["front", "append", "rolling", "batch3"]:
    prev, total, same, peak = [], 0, 0, 0
    for t in range(12):
        cur = request(mode, t)
        total += len(cur)
        same += lcp(prev, cur)
        peak = max(peak, len(cur))
        prev = cur
    print(mode, total, same, total - same, peak)
```

For each pair of adjacent requests I count identical units starting from the beginning. The first request has no predecessor, so its match length is zero. Everything else counts as outside the prefix, including repeated material that has changed position.

| Layout | Total input | Matched prefix | Outside prefix | Peak per turn |
| --- | ---: | ---: | ---: | ---: |
| Timestamp first | 64,524 | 0 | 64,524 | 8,193 |
| Append results, timestamp last | 64,524 | 56,320 | 8,204 | 8,193 |
| Update summary every turn | 37,644 | 23,040 | 14,604 | 3,201 |
| Update every three turns | 38,028 | 29,440 | 8,588 | 3,713 |

<figure class="lab-plot">
  <a :href="$withBase('/art/ai/prefix.en.svg')" target="_blank" rel="noopener">
    <img :src="$withBase('/art/ai/prefix.en.svg')" loading="lazy" width="760" height="464" alt="Total input and matched prefixes for the four layouts"/>
  </a>
  <figcaption>Over twelve simulated turns, the rolling summary sends 384 fewer units but puts 6,016 more units outside the common prefix.</figcaption>
</figure>

The zero in the first row follows from a deliberate assumption. The entire timestamp unit changes. A real date string often shares a year, month and day, so a few tokens might still match. All units here are synthetic. I ran the simulation locally without calling Gemini. The counts tell us nothing about measured tokens or actual cache hits.

## When does the smallest request cost more?

Compare the last two rows. The rolling summary sends 384 fewer units overall yet adds 6,016 units outside the prefix. Look at the fourth request to see why.

With a rolling summary, the previous version described the first result. It now describes the first two. The change in summary version ends the match just after the handbook. Updating once every three turns incurs a rewrite here too, but the next two requests can both keep that same summary.

Set the price of an unmatched unit to 1. Let `r` be the average cost of a matching unit, including misses. The table gives us the cost difference directly.

```text
Every turn − every three turns
= (14604 + 23040 × r) − (8588 + 29440 × r)
= 6016 − 6400 × r
```

Below `r = 0.94` the three-turn schedule costs less for these inputs. With no caching benefit, `r = 1` and the smaller rolling summary wins. **The break-even point of 0.94 depends on the assumptions above.** A real comparison must include the cost of generating each summary. Check whether the summary kept the bookseller’s requested edition, branch and inventory timestamp, too.

<Tradeoff experiment="prefix" />

## What I would measure in production

I’d replay the same dialogue under both policies with the same model and tools. For each turn, record total input, the cached amount reported by the API, time to first output and whether the final book meets the customer’s criteria. With `generateContent`, look at `usageMetadata.cachedContentTokenCount`. Model thresholds, routing and eviction all affect reuse. A local prefix match alone cannot tell you the savings.

Keep the inventory timestamp with the stock result. The stable selection handbook can be reused, while yesterday’s stock count has its own freshness requirements. A cache hit tells us the model has seen that input before. Someone still has to check the shelf.

One detail for reproducing this example today. Google’s [model page](https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash) now marks 3.5 Flash as deprecated. When replaying an old workflow, record the model version in the response so you can tell which environment you actually tested.
