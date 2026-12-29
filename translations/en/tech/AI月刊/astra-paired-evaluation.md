---
slug: "astra-paired-evaluation"
title: "After GPT-6.3 Astra, is a four-point gain enough to switch models?"
description: "Recalculate 500 public tasks in Python, count regressions behind the headline score and see why four wins out of four may still leave the question open."
highlight: "Four extra passes can hide anywhere from zero to sixteen regressions. Check the arithmetic again on 500 public tasks."
---

Suppose you maintain a tool for migrating scripts in batches. The old model migrates 80 programs out of 100 successfully. The new model handles 84. You're releasing tonight. Would you switch?

I'd ask for a list first. How many programs that worked yesterday would fail after the switch? From those two scores alone, the answer could be zero. It could also be sixteen.

## What does one leaderboard point measure?

[OpenAI released GPT-6.3 Astra in the API on December 11, 2026](https://help.openai.com/en/articles/9624314-model-release-notes). The [launch post](https://openai.com/index/introducing-gpt-6-3-astra/) includes a useful example, Vals Code Migration v1.1. Each task requires rewriting a program in another language while preserving its behavior. The launch page reports 89.6%.

Following the link to [Vals AI's leaderboard and scoring notes](https://www.vals.ai/benchmarks/code-migration-v1-1), I found a score of 91.83% for a model with the same name. I'd hold off on subtracting those numbers. The two tables alone don't establish whether the runs used identical settings. More importantly, the leaderboard scores the fraction of hidden tests passed. Each command-line program is migrated to four target languages. The four scores are averaged, and each source repository ultimately gets equal weight.

Take ten programs with ten tests each. A model that fails one test in every program and a model that passes nine programs perfectly and fails every test in the tenth both score 90%. If we require every test to pass before shipping a program, the first result gives us zero programs and the second gives us nine. Reading 89.6% as “almost nine in ten programs are ready to deploy” confuses those two measures.

For the rest of this example, a program earns 1 if all tests pass and 0 otherwise. The four-point gain in the opening comes from **two deliberately constructed examples**. It says nothing about GPT-6.3's actual margin.

## Four more passes can hide sixteen new failures

| Sample | Both pass | Only old passes | Only new passes | Both fail |
| --- | ---: | ---: | ---: | ---: |
| A | 80 | 0 | 4 | 16 |
| B | 64 | 16 | 20 | 0 |

<figure class="lab-plot">
  <a :href="$withBase('/art/ai/paired.en.svg')" target="_blank" rel="noopener">
    <img :src="$withBase('/art/ai/paired.en.svg')" loading="lazy" width="760" height="516" alt="The same four extra passes can hide very different regression counts"/>
  </a>
  <figcaption>Each sample contains 100 tasks. Orange squares mark regressions. Green squares mark tasks that went from failing to passing.</figcaption>
</figure>

<Tradeoff experiment="paired" />

Subtract the old total from the new one in each row. Tasks both models pass cancel out. All that remains is the number of new-only successes minus old-only successes. A gives `4 − 0` and B gives `20 − 16`. In B, those 16 regressions account for one fifth of the 80 tasks the old model handled correctly.

Suppose each regression in B takes two hours to investigate and each improvement saves an hour of manual work. Switching models adds 12 hours of work. Those times are hypothetical. Substitute your own figures to estimate the trade-off. If you saved only the headline scores, you won't have the task IDs needed to reconstruct that cost later.

## Are four wins out of four enough evidence?

What happens on another batch of similar tasks? Will the new version still have an advantage?

Assume tasks are independent and the two versions have equal overall pass probabilities. On tasks where exactly one version succeeds, either version winning is then like a toss of a fair coin. That's the idea behind the [exact McNemar test](https://www.statsmodels.org/stable/generated/statsmodels.stats.contingency_tables.mcnemar.html). Because both versions attempt the same task, we pair their results.

Sample A has just four discordant pairs. The probability of four heads or four tails is `2 × (1/2)⁴ = 0.125`. The new version won every contest, but there were only four. The 0.125 is the probability of seeing a result this extreme under the assumption of equal pass rates. It doesn't give a 12.5% probability that the new version failed to improve.

The following Python 3.8+ code uses the standard library to calculate a two-sided p-value. It also inverts the binomial distribution by bisection to obtain a [Clopper–Pearson exact interval](https://stat.ethz.ch/R-manual/R-devel/library/stats/html/binom.test.html).

```python
from math import comb

def cdf(k, n, p):
    return sum(comb(n, i) * p**i * (1 - p)**(n - i) for i in range(k + 1))

def invert(k, n, target):
    lo, hi = 0.0, 1.0
    for _ in range(60):
        mid = (lo + hi) / 2
        if cdf(k, n, mid) > target:
            lo = mid
        else:
            hi = mid
    return (lo + hi) / 2

def compare(both, losses, wins, neither):
    total = both + losses + wins + neither
    old = (both + losses) / total
    new = (both + wins) / total
    print(f"{old:.1%} -> {new:.1%}", "分歧", wins + losses)
    n = wins + losses
    if not n:
        print("没有分歧，无法估计条件胜率")
        return
    p_value = min(1, 2 * cdf(min(wins, losses), n, 0.5))
    low = 0 if wins == 0 else invert(wins - 1, n, 0.975)
    high = 1 if wins == n else invert(wins, n, 0.025)
    print(f"p={p_value:.4f} 条件胜率={wins/n:.1%} 区间=[{low:.1%}, {high:.1%}]")

compare(80, 0, 4, 16)
compare(64, 16, 20, 0)
```

| Sample | New version wins among discordant pairs | Two-sided p-value | 95% confidence interval for the conditional win rate |
| --- | ---: | ---: | ---: |
| A | 4 / 4 | 0.1250 | 39.8% to 100.0% |
| B | 20 / 36 | 0.6177 | 38.1% to 72.1% |

The interval answers one question. Given that exactly one version passes, how likely is the new version to win? You can't use it directly as a margin of error on the four-percentage-point change in the overall pass rate. Both intervals include 50%. At a prespecified significance level of 5%, neither sample gives enough evidence to reject equal pass rates. That also leaves equivalence unproven.

I used direct sums to make each step easy to check on small samples. With many discordant pairs, powers in the calculation can run into floating-point precision problems. Use a numerically stable statistics library for a larger analysis.

## Recalculating 500 public tasks

I downloaded two sets of per-task results from SWE-bench Verified dated December 11, 2025. One covers [GPT-5.2](https://raw.githubusercontent.com/SWE-bench/experiments/40f164d5b8f1d249bf95a6df8b74b577fd8e519d/evaluation/verified/20251211_mini-v1.17.2_gpt-5.2-2025-12-11/per_instance_details.json), the other [the same version labeled high](https://raw.githubusercontent.com/SWE-bench/experiments/40f164d5b8f1d249bf95a6df8b74b577fd8e519d/evaluation/verified/20251211_mini-v1.17.2_gpt-5.2-2025-12-11-high/per_instance_details.json). This is a recalculation of historical records. I didn't call either model again, and these results tell us nothing about GPT-6.3's score.

Both runs used mini-SWE-agent 1.17.2 with one attempt per task. [The first configuration](https://raw.githubusercontent.com/SWE-bench/experiments/40f164d5b8f1d249bf95a6df8b74b577fd8e519d/evaluation/verified/20251211_mini-v1.17.2_gpt-5.2-2025-12-11/metadata.yaml) leaves reasoning effort unspecified. [The second](https://raw.githubusercontent.com/SWE-bench/experiments/40f164d5b8f1d249bf95a6df8b74b577fd8e519d/evaluation/verified/20251211_mini-v1.17.2_gpt-5.2-2025-12-11-high/metadata.yaml) specifies high. Append the following to the previous snippet to download a pinned revision of the records. First verify that the task IDs match exactly, then pair by ID to avoid mismatches caused by file order.

```python
import json
from collections import Counter
from urllib.request import urlopen

rev = "40f164d5b8f1d249bf95a6df8b74b577fd8e519d"
base = (f"https://raw.githubusercontent.com/SWE-bench/experiments/{rev}"
        "/evaluation/verified/20251211_mini-v1.17.2_gpt-5.2-2025-12-11")

def load(suffix):
    with urlopen(base + suffix + "/per_instance_details.json", timeout=25) as r:
        rows = json.load(r)
    assert len(rows) == 500 and all(type(r["resolved"]) is bool for r in rows.values())
    return {key: row["resolved"] for key, row in rows.items()}

a, b = load(""), load("-high")
assert a.keys() == b.keys()
counts = Counter((a[k], b[k]) for k in a)
cells = [counts[pair] for pair in [(1, 1), (1, 0), (0, 1), (0, 0)]]
print(cells)
compare(*cells)
```

| Both pass | Only the first passes | Only high passes | Both fail |
| ---: | ---: | ---: | ---: |
| 325 | 20 | 34 | 121 |

<figure class="lab-plot">
  <a :href="$withBase('/art/ai/swe-bench.en.svg')" target="_blank" rel="noopener">
    <img :src="$withBase('/art/ai/swe-bench.en.svg')" loading="lazy" width="760" height="499" alt="A net gain of 14 hides 54 tasks whose outcome changed"/>
  </a>
  <figcaption>Each square represents a task, grouped by outcome. The 34 blue and 20 orange squares show where the two configurations differed.</figcaption>
</figure>

The first configuration passed 345 tasks and high passed 359, or 69.0% and 71.8%. Those numbers match the recorded scores. **The net gain of 14 came from 34 improvements and 20 regressions.** Among the 54 discordant pairs, high won 63.0%. The 95% confidence interval was 48.7% to 75.7% and the two-sided p-value was 0.0759.

Two limitations matter here. Tasks from one repository may share build problems, weakening the independence assumption. And with one attempt per task, we can't tell how many of the 20 regressions would recur reliably. Attributing the entire change to reasoning effort would go too far.

## Before release, I'd start with those 20 tasks

Export the regression list by task ID. Separate build failures, timeouts and changes in behavior. Hold the inputs, tools, budget and test environment fixed, then run both versions several times on critical tasks. Also retest a random sample that both versions originally passed to estimate ordinary run-to-run variation.

If many tasks come from the same repositories, I'd group by repository and resample whole repositories to estimate how much the score difference varies. Finally, list the critical behaviors that must survive the migration. If the old program reads a legacy file correctly and the new one silently drops a column, four extra passes elsewhere won't recover that data.
