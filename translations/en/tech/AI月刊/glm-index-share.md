---
slug: glm-index-share
title: "GLM-5.2 shares an index across four layers. How much overlap is enough?"
description: "A synthetic sparse attention experiment shows how the same candidate lists can preserve very different amounts of attention weight in a long context."
highlight: "In a twelve-layer example, four layers sharing an index retain 97.66% of positions but just 62.5% of the weight."
---

Imagine looking through a thousand-page product manual to find out where a device can be used. Two colleagues each pick 32 pages for you. They agree on 31 of them. If the missing page lists an exception for your region, the two sets of pages could lead you to opposite answers.

That’s the question I had while reading the GLM-5.2 technical post. If neighboring attention layers pick similar positions, can they make that selection just once? How can we tell whether the few differences matter?

On June 17, 2026, Z.ai described how it built a million-token context in its [technical post on GLM-5.2](https://huggingface.co/blog/zai-org/glm-52-blog) and published the [model weights and configuration](https://huggingface.co/zai-org/GLM-5.2). One change, IndexShare, groups the layers in fours. The first layer selects candidate positions, and the next three reuse the list. The cost of preparing that list explains the appeal.

## Why can sparse attention still be slow?

In a simplified sparse attention pipeline, a lightweight indexer scores positions in the history for a given query. It picks the top K. The more expensive attention computation can then concentrate on those K positions.

Finding the candidates still involves searching a long history. With a million positions preceding the next token, the indexer can have a million scores to compute even if it keeps only a small fraction. While processing the full input, each query position has a different history. This work grows rapidly with sequence length.

The [IndexCache paper](https://arxiv.org/abs/2603.12201) makes use of the substantial overlap between positions selected in consecutive layers. Some layers retain their indexer and other layers reuse the resulting indices. **The shared object is the list of positions to consult.** Each layer still computes attention for its own queries. The same position can carry different weights in different layers.

Z.ai reports introducing this sharing scheme during mid-training. That detail matters. Switching off three out of four indexers at inference time in a model trained with per-layer selection gives the model no opportunity to adapt to the constraint.

## A counterexample with one changing entry

Take 12 layers and 256 candidate positions per layer. Of the ideal top 32 positions in each layer, 31 are always useful. The last one changes from layer to layer. For easy arithmetic, give every other position zero weight.

In the first case, all 32 useful positions have weight one. In the second, each of the 31 fixed positions has weight one and the changing position has weight 31. The candidate lists in the two cases are identical. Only the importance of the entries changes.

Run `share.py` with plain Python 3. To measure what reuse loses, the program computes the ideal list in every layer as a reference. The `picks` counter counts only selections required by the policy under test, excluding that reference calculation.

```python
N, K, L = 256, 32, 12

def run(step, focus):
    picks = 0
    overlap = mass = 0
    for layer in range(L):
        score = [1] * (K - 1) + [0] * (N - K + 1)
        score[K - 1 + layer] = focus
        ideal = set(sorted(range(N), key=score.__getitem__, reverse=True)[:K])
        if layer % step == 0:
            saved = ideal
            picks += 1
        overlap += len(saved & ideal) / K
        mass += sum(score[i] for i in saved) / sum(score)
    return picks, overlap / L, mass / L

for step in (1, 2, 4):
    picks, overlap, light = run(step, 1)
    _, _, heavy = run(step, 31)
    print(step, picks, f"{overlap:.2%}", f"{light:.2%}", f"{heavy:.2%}")
```

Position overlap is the size of the intersection between the reused and ideal lists divided by 32. Weight coverage is the fraction of the layer’s total weight retained by the reused list. I calculate each measure separately for each layer and average over the twelve layers.

| Selection policy | Selections | Position overlap | Uniform coverage | Concentrated coverage |
| --- | ---: | ---: | ---: | ---: |
| Select every layer | 12 | 100.00% | 100.00% | 100.00% |
| Share across two layers | 6 | 98.44% | 98.44% | 75.00% |
| Share across four layers | 3 | 97.66% | 97.66% | 62.50% |

<figure class="lab-plot">
  <a :href="$withBase('/art/ai/index-share.en.svg')" target="_blank" rel="noopener">
    <img :src="$withBase('/art/ai/index-share.en.svg')" loading="lazy" width="760" height="496" alt="Position overlap and weight coverage with one, two or four layers per index"/>
  </a>
  <figcaption>Each layer retains 32 positions. As the changing entry becomes more important, position overlap increasingly overstates weight coverage.</figcaption>
</figure>

You can check the last cell by hand. The first layer of each group has its ideal list and keeps all the weight. Each of the next three misses the most important entry, retaining 31 of the original 62 units. The group average is `(1 + 0.5 + 0.5 + 0.5) / 4`, or 62.5%.

The overlap figure includes the three layers that make fresh selections. Look only at the nine layers that reuse a list and the overlap is `31 / 32`, with just half the weight covered in the second case. Separating these layers is a useful first step when debugging.

## How far does the result generalize?

The counterexample shows that position overlap alone cannot determine weight coverage. I assigned the weights by hand and did not load GLM-5.2. A real model uses different computations for indexer scores and attention weights. Selected positions also undergo normalization and weighted vector aggregation. Losing half the weight does not imply a 50% error in the output vector, and it tells us little about question-answering accuracy.

Reducing twelve selections to three saves nine selection operations. Cache reads, attention and the rest of the network still take time. Suppose indexing accounts for 40% of latency and all other costs stay fixed. The remaining time would be `60% + 40% / 4 = 70%`. This arithmetic illustrates the cost breakdown. It cannot predict throughput on a particular GPU.

For a long-context assistant that answers questions about manuals, I would build a set of exception-clause tests. Keep almost all the text identical and change one regional restriction. Move it to the beginning, middle and end. Require both an answer and a page reference. First check whether the conclusion changes with that single edit. Then compare time to first token and generation speed under the same context length and concurrency. Those measurements would help me judge whether the saved selections were worthwhile.
