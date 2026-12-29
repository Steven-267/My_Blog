---
slug: "astra-sol-routing"
title: "GPT-6.2 pricing differs fourfold. Should Sol get the first try?"
description: "Price 100 simulated support tickets with Sol, Astra and a two-stage route. The savings depend on which tickets you can identify for a second pass."
highlight: "Which 30 tickets deserve a second pass? Move the threshold to compare the simulated bill with the final number of correct assignments."
---

Suppose Sol costs one cent to process a support ticket and Astra costs four. How would you allocate 100 tickets?

One tempting approach sends every ticket to Sol first, then asks Astra to redo any that look unreliable. Even if half the tickets need a second pass, the total is only $3, a dollar less than sending everything straight to Astra.

The difficult part is deciding what “unreliable” looks like. An answer that picks the wrong queue can still contain immaculate JSON. How can a program tell which ticket to redo?

## What exactly costs four times as much?

[OpenAI introduced GPT-6.2 Sol and Astra in the API on November 17, 2026](https://help.openai.com/en/articles/9624314-model-release-notes). The [Standard API prices at launch](https://openai.com/index/introducing-gpt-6-2-astra-sol/) below are in **US dollars per million tokens**.

| Model | Uncached input | Cached input | Output |
| --- | ---: | ---: | ---: |
| GPT-6.2 Sol | 2.00 | 0.10 | 10.00 |
| GPT-6.2 Astra | 8.00 | 0.40 | 40.00 |

The ratio is four to one in every column. The cost per completed task changes if the models read or write different amounts of text. The launch post has a useful example. In OpenAI's FrontierCode 2.0 results at the highest reasoning effort, the two models scored within 0.5 points of each other while Sol cost about one fifth as much per task as Astra. That ratio applies to the benchmark. We need a separate calculation for support tickets.

To isolate the effect of routing, I fixed every call at 2,000 uncached input tokens and 600 billable output tokens, with no tool calls. Sol costs `(2000 × 2 + 600 × 10) / 1000000 = 0.01` dollars and Astra costs $0.04.

If `m` tickets need a second pass, the bill is `1 + 0.04 × m` dollars. At `m = 75` the total matches the $4 cost of sending everything straight to Astra. **To save money, the retry rate has to stay below 75%.** Now we can ask how many mistakes those savings might cost us.

## What can the router observe?

Imagine a customer support system that takes a ticket and product details and assigns a queue. After the first pass, the program can check three signals. Each adds one point to a risk score.

- The ticket mentions at least two products.
- It quotes an earlier ticket that may still contain the previous request.
- Sol's chosen queue doesn't match the product line recorded on the ticket form.

The first two are visible in the incoming request. The third requires Sol's answer. All three are clues. A customer might submit a product B question through product A's form, and the model might correctly fix that mistake.

I use a threshold on this score. At or above the threshold, Astra reads the original ticket independently and its answer replaces Sol's. Below it, the system keeps Sol's answer. The [FrugalGPT paper](https://arxiv.org/abs/2305.05176) discusses this kind of cascade. I'm using hand-written rules so the cost of each call is easy to trace.

## Replay 100 simulated tickets

The groups below are **hypothetical data built for this example**. I didn't call either model. In practice, start with historical tickets whose correct queues have been confirmed by people. Run both models on each ticket and judge both with the same criteria. Count the results by risk score and by which models were correct to get the four rows at the start of the script.

Keep both answers for every ticket. If you collect only tickets that were actually retried, you'll miss errors in the low-risk group and have no basis for estimating what a lower threshold would recover.

```python
# 风险，两个都过，只有 Sol 过，只有 Astra 过，两个都没过
groups = [(0, 36, 3, 1, 0),
          (1, 27, 1, 2, 0),
          (2, 11, 2, 5, 2),
          (3, 0, 0, 8, 2)]
rows = []
for risk, *counts in groups:
    for count, (sol, astra) in zip(counts, [(1, 1), (1, 0), (0, 1), (0, 0)]):
        rows.extend([(risk, sol, astra)] * count)

def price(rate_in, rate_out, inputs=2000, outputs=600):
    return (inputs * rate_in + outputs * rate_out) / 1_000_000

s, a = price(2, 10), price(8, 40)
n = len(rows)
sol_pass = sum(sol for _, sol, _ in rows)
for threshold in (4, 3, 2, 1, 0):
    retry = [(x, y) for risk, x, y in rows if risk >= threshold]
    wins = retry.count((0, 1))
    losses = retry.count((1, 0))
    passed = sol_pass + wins - losses
    cost = n * s + len(retry) * a
    print(threshold, len(retry), wins, losses, passed, f"{cost:.2f}")

print("直接用 Astra", sum(y for _, _, y in rows), f"{n * a:.2f}")
```

| Strategy | Retried | Fixed | Made worse | Final passes | Total cost (USD) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Sol only, threshold 4 | 0 | 0 | 0 | 80 | 1.00 |
| Risk score ≥ 3 | 10 | 8 | 0 | 88 | 1.40 |
| Risk score ≥ 2 | 30 | 13 | 2 | 91 | 2.20 |
| Risk score ≥ 1 | 60 | 15 | 3 | 92 | 3.40 |
| Retry all, threshold 0 | 100 | 16 | 6 | 90 | 5.00 |
| Astra directly | 0 | — | — | 90 | 4.00 |

<figure class="lab-plot">
  <a :href="$withBase('/art/ai/routing.en.svg')" target="_blank" rel="noopener">
    <img :src="$withBase('/art/ai/routing.en.svg')" loading="lazy" width="760" height="531" alt="How many extra successful tasks did the additional spending buy?"/>
  </a>
  <figcaption>On these 100 simulated tickets, lowering the threshold from 2 to 1 cost another $1.20 for one extra pass.</figcaption>
</figure>

<Tradeoff experiment="routing" />

Take threshold 2. Of the 30 tickets sent for a second pass, 13 errors were corrected and two good answers became errors. Among the remaining 15, both models got 11 right and four wrong. Three of the 70 tickets that went through without a retry were incorrect. That gives us an independent check on the final count of 91, since `100 − 2 − 4 − 3 = 91`.

Did the rules actually help? Compare them with random selection on the same $2.20 budget. If we randomly pick 30 of the 100 tickets, each has a 30% chance of a retry. Retrying all tickets would fix 16 and break six, so the expected number of passes with random selection is `80 + 0.3 × (16 − 6) = 83`. Using risk scores gets 91 for the same money. That gap shows only that the three rules select well on this constructed dataset. In practice, compare them on examples that played no part in designing the rules.

Now lower the threshold from 2 to 1. The extra 30 retries cost $1.20, recover two more tickets and break one, for a net gain of one. If we need at least 90 passes per 100 tickets, threshold 2 is the least expensive option that qualifies in this sample. If we need 92, we have to pay the extra cost.

## When would this table stop applying?

**Passing the first answer along.** Suppose Astra receives all 600 of Sol's output tokens as additional uncached input while the second response stays the same length. Each retry costs another $0.0048. With 60 retries, the bill rises from $3.40 to about $3.69. More importantly, Astra now sees Sol's answer, so the earlier table of independent outcomes can no longer be reused directly.

**Recognizing hard tickets in advance.** If the request alone shows that a class of tickets must go to Astra, routing directly saves a call and a wait. The third signal, which depends on Sol's answer, is unavailable at that stage. Evaluate direct routing using only information visible when the request arrives.

**A change in the ticket mix.** A product launch or a surge of returning customers quoting old tickets can quickly raise the retry rate. Before release, I'd freeze the threshold and retest on a later batch of tickets. For each product line, I'd count corrections and regressions, check actual charges and measure latency for the slowest requests. After launch, I'd keep sampling the tickets that went straight through. Otherwise the dashboard will show every ticket a retry rescued and miss the errors that never reached the second pass.
