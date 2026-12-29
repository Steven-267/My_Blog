---
slug: embeddinggemma-retrieval
title: "Can reranking recover what a 128-dimensional embedding misses?"
description: "Compare Google’s EmbeddingGemma 2 scores and the cost of storing a million vectors. Then separate retrieval errors from ranking errors with 96 synthetic queries."
highlight: "Start with multilingual and multimodal benchmarks, then use 96 synthetic queries to see which results disappear before reranking."
---

I’m searching through screen recordings for the few seconds when a blue button moves from the right side to the left. Eight clips show the same page. The narrations sound similar. The position of the button and the pointer are the only clues.

Suppose the search engine consistently finds the right page but often picks the wrong clip. Could I use short vectors to choose four candidates and long vectors to rank them? I would start with one measurement. **How often do the first four candidates include the clip I want?**

On October 6, 2026, Google released [EmbeddingGemma 2](https://blog.google/innovation-and-ai/technology/developers-tools/embeddinggemma-2/). It maps text, images, audio and video into a shared vector space. The full output has 768 dimensions. You can keep the first 512, 256 or 128 dimensions as needed. Google’s [developer guide](https://developers.googleblog.com/embeddinggemma-2-the-developer-guide/) describes short vectors as an option for first-stage retrieval.

## What happens when we drop five out of six dimensions?

The [model card](https://gemma.ai/models/embeddinggemma/model-card-v2/) and [official model repository](https://huggingface.co/google/embeddinggemma-2) report results at several dimensions. I chose two columns, the multilingual MTEB v2 task mean and the aggregate multimodal MMEB v2 score. The last column is my calculation for one million vectors at four bytes per component, in decimal GB.

| Dimensions | Multilingual MTEB v2 | MMEB v2 | One million raw vectors |
| ---: | ---: | ---: | ---: |
| 768 | 61.36 | 59.01 | 3.072 GB |
| 512 | 61.17 | 58.38 | 2.048 GB |
| 256 | 60.41 | 56.24 | 1.024 GB |
| 128 | 57.89 | 45.65 | 0.512 GB |

Within each benchmark, going from 768 to 128 dimensions costs 3.47 points on text and 13.36 points on multimodal tasks. On the multimodal benchmark, the drop from 768 to 256 is just 2.77 points. The last step from 256 to 128 costs another 10.59.

The two scores aggregate different tasks and metrics. Treating 13.36 points as the fraction of videos I will miss would lead to a poor capacity estimate. The numbers are useful for setting test priorities. For mixed text and image retrieval I would keep 768 as the control, test 256 first, then evaluate 128 as a separate candidate-generation option.

## Why can we take a prefix of the vector?

[Matryoshka representation learning](https://arxiv.org/abs/2205.13147) trains prefixes of different lengths to perform the task. That gives even a short prefix useful information. For an embedding model trained without a similar objective, check how truncation affects quality before relying on it.

There is a second step that is easy to miss. A unit-length vector usually has a shorter norm after truncation. The amount lost varies by document. If you use a dot product to compute cosine similarity, normalize the shortened query and each shortened document again.

Consider a query prefix `[1, 0]` and two document prefixes `[0.2, 0]` and `[0.6, 0.6]`. The raw dot product favors the second document at 0.6. After normalization, the first has exactly the right direction and scores 1. The second scores about 0.707. The order reverses. If your database provides cosine similarity, check where it handles those norms.

## A deliberately confusing retrieval experiment

This experiment isolates the retrieval pipeline. **I did not download the model or use synthetic scores to estimate EmbeddingGemma 2 accuracy.** Python generates twelve topics with eight similar records each. Each record shares a topic vector with its neighbors and carries its own detail signal. I weaken those details in the first 128 dimensions to mimic a prefix that recognizes the page but struggles with the action in the clip.

Add noise to each record to create a query. Each query has exactly one correct answer, its source record, giving 96 answers overall. An exhaustive scan avoids introducing approximate-index misses. Save the code as `retrieval.py` and run `python3 retrieval.py`.

```python
from math import sqrt
from random import Random

rnd = Random(1006)

def unit(v):
    length = sqrt(sum(x*x for x in v))
    return [x / length for x in v]

def dot(a, b):
    return sum(x*y for x, y in zip(a, b))

def noise():
    return rnd.gauss(0, 1)

docs, queries = [], []
for _ in range(12):
    topic = [noise() for _ in range(768)]
    for _ in range(8):
        v = [a + (.15 if i < 128 else .33) * noise()
             for i, a in enumerate(topic)]
        docs.append(unit(v))
        queries.append(unit([x + 2.2 * noise() for x in v]))

for d in (128, 256, 512, 768):
    short = [unit(v[:d]) for v in docs]
    direct = found = rerank = 0
    for target, q in enumerate(queries):
        prefix = unit(q[:d])
        scores = [dot(prefix, v) for v in short]
        ids = sorted(range(len(docs)), key=scores.__getitem__, reverse=True)
        candidates = ids[:4]
        best = max(candidates, key=lambda i: dot(q, docs[i]))
        direct += int(ids[0] == target)
        found += int(target in candidates)
        rerank += int(best == target)
    print(d, direct, found, rerank)
```

Here are the hit counts I got with Python 3.14.5. Each column has a denominator of 96. The final column always uses all 768 dimensions to rescore the four candidates.

| First-stage dimensions | Direct top 1 | In top 4 | Top 1 after reranking |
| ---: | ---: | ---: | ---: |
| 128 | 25 | 67 | 66 |
| 256 | 72 | 93 | 92 |
| 512 | 86 | 96 | 95 |
| 768 | 95 | 96 | 95 |

<figure class="lab-plot">
  <a :href="$withBase('/art/ai/embedding.en.svg')" target="_blank" rel="noopener">
    <img :src="$withBase('/art/ai/embedding.en.svg')" loading="lazy" width="760" height="515" alt="Direct hits, top-four inclusion and reranked hits across four vector lengths"/>
  </a>
  <figcaption>Direct and reranked hits count first place only. Top-four inclusion bounds what the reranker can recover. All data here is synthetic.</figcaption>
</figure>

The 128-dimensional row tells the most useful story. Reranking lifts the number of first-place hits from 25 to 66. Of the remaining 30 misses, 29 lost the answer during candidate selection. Only once did the answer make the top four and then lose after rescoring.

I changed `ids[:4]` to `ids[:8]` and left everything else alone. At 128 dimensions the number of candidate hits rose from 67 to 95, with 94 hits after reranking. Expanding the list to 16 brought the reranked hit count to 95, matching the exhaustive full-vector search. Each query now had to retrieve 16 long vectors instead of four.

Each topic in this experiment happens to have eight records. That makes a shortlist of eight particularly effective. Real collections rarely have such regular topic sizes. The transferable result is the upper bound. As long as the second stage cannot look outside the shortlist, final top-one accuracy cannot exceed first-stage candidate recall.

## Which storage cost goes down?

Keeping 128-dimensional vectors in memory and a full 768-dimensional copy on disk for reranking requires 3.584 GB of raw arrays for a million records. Index nodes, document IDs and metadata add more. This design saves resident memory and may pay for it in second-stage random reads.

For a real comparison I’d split the same queries into groups such as text to text, text to image and narration to video. Keep hard cases that share a topic but differ in detail. Run an exact scan first and record top-four recall and reranked top-one accuracy for each group. Then switch to the proposed approximate index and measure the extra misses.

Finally, hold the machine and concurrency fixed. Measure throughput, end-to-end P95 latency and resident memory both cold and warm. Include the time spent fetching long vectors. If the system spends most of its time waiting for disk, doubling the speed of the short-vector dot products might go unnoticed by the person using the search box.
