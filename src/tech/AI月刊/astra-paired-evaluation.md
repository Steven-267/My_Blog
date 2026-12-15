---
date: 2026-12-15
reviewMonth: "2026-12"
reviewSpan: 上半月
series: 月度手记
column: AI 应用
art: agent
cover: /art/ai/paired.jpg
experiment: astra-paired-evaluation.py
highlight: 同样是多过四题，回退却可以从 0 到 16 题。再复算一组 500 题的公开记录。
author: Steven267
isOriginal: true
title: GPT-6.3 Astra 发布之后，评测涨了四分就该换模型吗？
description: 从代码迁移榜单的计分方式，到 500 道公开任务的逐题复算。用 Python 看清总分背后的退步，以及为什么四战全胜也可能证据不足。
category:
  - 技术教程
tag:
  - 月度手记
  - GPT-6.3
  - 模型评测
  - SWE-bench
  - Python
---

假设你维护一个批量迁移脚本的工具。旧模型能迁好 100 个程序里的 80 个，新模型能迁好 84 个。今晚要发版，你愿意直接换吗？

我想先拿到一份名单。昨天能用、今天换了模型就不能用的程序，到底有几个？光看这两个分数，答案可以是零，也可以是十六。

## 先看看榜单里的一分是什么

[2026 年 12 月 11 日，OpenAI 在 API 中推出 GPT-6.3 Astra](https://help.openai.com/en/articles/9624314-model-release-notes)。[发布文章](https://openai.com/index/introducing-gpt-6-3-astra/)里有一项很适合讨论这个问题的评测，叫 Vals Code Migration v1.1。任务是把程序改写成另一种语言，还得保留原来的行为。发布页给出的成绩是 89.6%。

顺着链接打开 [Vals AI 的榜单和计分说明](https://www.vals.ai/benchmarks/code-migration-v1-1)，我查到的同名模型成绩是 91.83%。先别急着相减。两边的运行设置是否完全相同，光看这两张总表没法确认。更重要的是，榜单按隐藏测试的通过比例计分。一个命令行程序要迁到四种目标语言，先对四次成绩取平均，最后每个源仓库权重相同。

举个极端例子。十个程序，每个都有十条测试。每个程序都错一条，和九个全对、一个全错，平均通过率都是 90%。如果发版要求一个程序通过全部测试，前者能交付零个，后者能交付九个。把 89.6% 读成「差不多九成程序可以直接上线」，就把两件事混在了一起。

下面改用一个明确的验收条件，全部测试通过才记 1，否则记 0。开头的四分来自**两组特意构造的例子**，与 GPT-6.3 的实际分差无关。

## 同样多过四题，可能多出十六个故障

| 样本 | 两边都过 | 只有旧版过 | 只有新版过 | 两边都失败 |
| --- | ---: | ---: | ---: | ---: |
| 甲 | 80 | 0 | 4 | 16 |
| 乙 | 64 | 16 | 20 | 0 |

<figure class="lab-plot">
  <a :href="$withBase('/art/ai/paired.svg')" target="_blank" rel="noopener">
    <img :src="$withBase('/art/ai/paired.svg')" loading="lazy" width="760" height="516" alt="同样多通过 4 题，回退规模完全不同"/>
  </a>
  <figcaption>图中两组各有 100 题。橙色方格标出回退题，绿色方格标出由错变对的题。</figcaption>
</figure>

<Tradeoff experiment="paired" />

把两行分别加一遍，两版都通过的题会在相减时抵消。最后只剩下「新版独有的成功数」减去「旧版独有的成功数」。甲是 `4 − 0`，乙是 `20 − 16`。乙里那 16 个退步，恰好占旧版原来能做对的 80 题的五分之一。

假如乙里的每次退步都要花两小时排查，每次改善能省一小时人工处理，新版反而让人多干了 12 小时。这个工时是假设的，换成自己的数据就能算出盈亏。只存每次评测的总分，事后想补这笔账都找不到题号。

## 四战全胜，证据够吗？

接下来问另一个问题。再来一批类似任务，新版还占优吗？

先假定不同任务彼此独立，两个版本总体通过率相等。那么在只有一方通过的题里，胜负就像抛一枚公平硬币。这是[精确 McNemar 检验](https://www.statsmodels.org/stable/generated/statsmodels.stats.contingency_tables.mcnemar.html)的思路。同一道题给两边各做一次，就得把它们配成一对。

甲只剩四道分歧题。四次全正面或全反面的概率是 `2 × (1/2)⁴ = 0.125`。样本里确实一场没输，但只有四场。这里的 0.125 是在两版真有同样通过率的假设下，看到这么极端结果的概率。不能把它读成「有 12.5% 的可能新版没进步」。下面用 Python 3.8 以上的标准库算双侧 p 值，顺便用二分法反解二项分布，得到[Clopper–Pearson 精确区间](https://stat.ethz.ch/R-manual/R-devel/library/stats/html/binom.test.html)。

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

| 样本 | 新版在分歧题里胜出 | 双侧 p 值 | 分歧题胜率的 95% 置信区间 |
| --- | ---: | ---: | ---: |
| 甲 | 4 / 4 | 0.1250 | 39.8% 至 100.0% |
| 乙 | 20 / 36 | 0.6177 | 38.1% 至 72.1% |

这里的区间只回答「已知双方恰有一个通过，新版胜出的概率是多少」。它不能直接给总通过率的四个百分点加上误差范围。两行区间都覆盖了 50%，按事先定好的 5% 显著性水平，都还没有足够证据拒绝两版通过率相同的假设。也不能据此断言两版等效。

上面的求和为了让每一步都容易核对，只适用于这样的小样本。分歧题数很大时，直接乘方会遇到浮点精度问题，实际分析宜换成经过数值稳定性处理的统计库。

## 拿 500 个公开任务试一次

我从 SWE-bench Verified 取了两份标注为 2025 年 12 月 11 日的逐题记录，一份是 [GPT-5.2](https://raw.githubusercontent.com/SWE-bench/experiments/40f164d5b8f1d249bf95a6df8b74b577fd8e519d/evaluation/verified/20251211_mini-v1.17.2_gpt-5.2-2025-12-11/per_instance_details.json)，另一份是[同一版本标为 high 的配置](https://raw.githubusercontent.com/SWE-bench/experiments/40f164d5b8f1d249bf95a6df8b74b577fd8e519d/evaluation/verified/20251211_mini-v1.17.2_gpt-5.2-2025-12-11-high/per_instance_details.json)。这一段只复算历史记录，没有重新调用模型，也不能用来给 GPT-6.3 打分。

两份记录都用 mini-SWE-agent 1.17.2，每题一次尝试。[第一份的配置](https://raw.githubusercontent.com/SWE-bench/experiments/40f164d5b8f1d249bf95a6df8b74b577fd8e519d/evaluation/verified/20251211_mini-v1.17.2_gpt-5.2-2025-12-11/metadata.yaml)没写推理强度，[第二份](https://raw.githubusercontent.com/SWE-bench/experiments/40f164d5b8f1d249bf95a6df8b74b577fd8e519d/evaluation/verified/20251211_mini-v1.17.2_gpt-5.2-2025-12-11-high/metadata.yaml)标了 high。把下面的代码接到前一段末尾，联网下载固定版本的记录。先检查任务编号完全相同，再按编号配对，避免按文件行序误配。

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

| 两边都过 | 仅第一份过 | 仅 high 过 | 两边都失败 |
| ---: | ---: | ---: | ---: |
| 325 | 20 | 34 | 121 |

<figure class="lab-plot">
  <a :href="$withBase('/art/ai/swe-bench.svg')" target="_blank" rel="noopener">
    <img :src="$withBase('/art/ai/swe-bench.svg')" loading="lazy" width="760" height="499" alt="净增 14 题，背后有 54 道题的结果变了"/>
  </a>
  <figcaption>每个小方格是一道题，按结果分组。蓝色 34 题与橙色 20 题是两组配置回答不同的部分。</figcaption>
</figure>

第一份过了 345 题，high 过了 359 题，分别是 69.0% 和 71.8%，与两份配置中记录的分数吻合。**净增 14 题的背后，有 34 题改善，也有 20 题退步。** 54 道分歧题里 high 胜率为 63.0%，95% 置信区间为 48.7% 至 75.7%，双侧 p 值为 0.0759。

这里有两个限制。多道题可能来自同一个仓库，碰到相似的构建问题，独立性假设就会打折。每题也只跑了一次，那 20 道题里有多少能稳定复现，现有结果回答不了。把变化全归给推理强度，就走得太远了。

## 发版前我会先查那 20 题

先按任务编号导出退步清单，分开看构建失败、超时和行为变化。再固定输入、工具、预算和测试环境，对关键任务重复跑两版，同时随机抽一批原本两边都过的任务复测，看看平时的波动有多大。

如果数据里有许多来自同一仓库的任务，我还会按仓库分组，每次抽整个仓库来估计分差的波动。最后把不能退步的关键路径单独列出来。假如迁移前的程序能正常读入旧文件，迁移后却悄悄漏掉一列，其他地方多通过四道题也补不回来。
