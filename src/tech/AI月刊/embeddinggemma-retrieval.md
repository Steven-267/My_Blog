---
date: 2026-12-15
reviewMonth: "2026-10"
series: 月度手记
column: AI 应用
art: agent
cover: /art/ai/embedding.jpg
experiment: embeddinggemma-retrieval.py
highlight: 对照多语与多模态评测，再用 96 条合成查询定位召回与重排各自损失的结果。
author: Steven267
isOriginal: true
title: EmbeddingGemma 2 从 768 维缩到 128 维，漏掉的结果还能找回来吗？
description: 对照 Google 的分维度评测，计算百万条向量的存储量。再用 96 个合成查询拆开候选召回和重排，定位哪些损失能补，哪些在第一步就已发生。
tag:
  - 月度手记
  - EmbeddingGemma
  - 多模态检索
  - 向量检索
  - Python
category:
  - 技术教程
---

想在一堆录屏里找出「蓝色按钮从右侧移到左侧」的那几秒。库里恰好有八段同一页面的演示，旁白相似，区别只在按钮和光标的位置。

如果检索系统总能找到正确的页面，却经常挑错那段视频，能不能先用短向量挑四段，再用长向量细排？我会先看一个数字。**在第一轮的四个候选里，究竟有多少次包含目标片段？**

2026 年 10 月 6 日，Google 发布了 [EmbeddingGemma 2](https://blog.google/innovation-and-ai/technology/developers-tools/embeddinggemma-2/)。它能把文本、图片、音频和视频映射到共同的向量空间，原始输出是 768 维，可以按需保留前 512、256 或 128 维。[同日发布的开发指南](https://developers.googleblog.com/embeddinggemma-2-the-developer-guide/)也把短向量初筛列作一种用法。

## 同样砍掉六分之五的维度，得分变化有多大？

先看 [Google 官方模型卡](https://gemma.ai/models/embeddinggemma/model-card-v2/)中的分维度结果。[官方模型仓库](https://huggingface.co/google/embeddinggemma-2)也列出了对应评测。下面选两列，第一列是多语文本 MTEB v2 的任务平均分，第二列是多模态 MMEB v2 的综合分。最后一列由我按一百万条、每个分量四字节计算，使用十进制 GB。

| 保留维度 | 多语 MTEB v2 | MMEB v2 | 百万条原始向量 |
| ---: | ---: | ---: | ---: |
| 768 | 61.36 | 59.01 | 3.072 GB |
| 512 | 61.17 | 58.38 | 2.048 GB |
| 256 | 60.41 | 56.24 | 1.024 GB |
| 128 | 57.89 | 45.65 | 0.512 GB |

在各自的基准内比较，768 维降到 128 维，文本一列少了 3.47 分，多模态一列少了 13.36 分。单看后者，768 到 256 维只降了 2.77 分，最后从 256 缩到 128 维又丢掉 10.59 分。

这两列汇总的任务和指标不同。把 13.36 分直接解释成「我的视频有 13.36% 找不到」会误导容量规划。它更适合用来确定测试顺序。做图文混搜，我会保留 768 维作对照，先测 256 维，再单独评估 128 维做初筛的效果。

## 为什么能直接取前面几维？

[Matryoshka 表征学习](https://arxiv.org/abs/2205.13147)在训练时就让不同长度的向量前缀承担任务。这样短前缀也学到了可用的信息。普通向量模型如果没有做过类似训练，随手截掉尾部的效果需要另行验证。

还有个容易漏掉的动作。模型输出的完整向量即便长度为 1，截断后的向量长度也往往小于 1，而且不同文档缩短的程度不同。用点积实现余弦相似度时，要对截短后的查询和文档分别做归一化。

举个例子。查询前缀是 `[1, 0]`，两份文档的前缀是 `[0.2, 0]` 和 `[0.6, 0.6]`。按原始点积，第二份以 0.6 胜出。归一化后，第一份方向完全一致，得分 1，第二份约为 0.707，名次正好颠倒。如果检索库已经按余弦计算，就要先确认它在哪一步处理长度。

## 做一个故意容易混淆的检索实验

下面只测检索流程，**没有下载模型，也没有用合成分数估计 EmbeddingGemma 2 的精度**。用 Python 生成 12 个主题，每个主题 8 条相近记录。它们共享主题向量，再叠加各自的细节。刻意让前 128 维的细节较弱，模拟短前缀能认出同一页面，却难以区分不同操作片段的情况。

每条记录加一次噪声，作为对应查询。每个查询只认自己的原始记录，共 96 个正确答案。直接遍历所有文档，排除近似索引漏查的影响。保存成 `retrieval.py`，运行 `python3 retrieval.py`。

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

以下是我用 Python 3.14.5 跑出的命中次数。每一列的分母都是 96，最后一列始终用完整的 768 维向量给入围的四条记录重新打分。

| 初筛维度 | 直接排第一 | 进入前四 | 重排后第一 |
| ---: | ---: | ---: | ---: |
| 128 | 25 | 67 | 66 |
| 256 | 72 | 93 | 92 |
| 512 | 86 | 96 | 95 |
| 768 | 95 | 96 | 95 |

<figure class="lab-plot">
  <a :href="$withBase('/art/ai/embedding.svg')" target="_blank" rel="noopener">
    <img :src="$withBase('/art/ai/embedding.svg')" loading="lazy" width="760" height="515" alt="被粗检漏掉的向量，重排也找不回来"/>
  </a>
  <figcaption>直接命中与重排命中只计第一名。进入前四是重排能命中的上限。本图使用合成数据。</figcaption>
</figure>

128 维这组最值得拆开看。重排后第一名命中次数从 25 提升到 66。剩下 30 次失败里，29 次是第一轮就把正确答案筛掉了，只有 1 次是答案已经进了前四，长向量依然没把它排到第一。

我又把 `ids[:4]` 改成 `ids[:8]`，其他地方保持不变。128 维的候选命中从 67 提到 95，重排后命中 94 次。继续改到 16 个候选，重排后命中 95 次，刚好追平全量检索。代价是每次要读回的长向量从 4 条增加到 16 条。

这组实验里每个主题刚好有八条记录，扩到八个候选尤其划算，真实资料库的主题大小很难这样整齐。能迁移到其他场景的是这条上限。只要第二轮不能去候选集之外找新记录，最终首位命中率就无法超过第一轮的候选命中率。

## 省下的是哪一块空间？

如果把 128 维索引放在内存里，同时在磁盘上保留一份完整的 768 维向量供重排使用，一百万条数据的两份原始数组合计已经有 3.584 GB。再加上索引节点、文档编号和元数据，整套系统占用的空间还要更大。这个方案省的是常驻内存，代价可能落在第二轮的随机读上。

实际选型时，我会把同一批查询分成文本找文本、文本找图片、旁白找视频等几组，保留那些主题相同但细节不同的难例。先全量精确打分，记录每组的前四命中率和重排首位命中率。再换成准备上线的近似索引，单独看多丢了多少条。

最后固定机器和并发数，分别测冷启动与预热后每秒完成的查询数、端到端 P95 延迟和常驻内存。计时要包含读回长向量的开销。若大部分时间都在等磁盘，单独把短向量点积再加速一倍，搜索框里的人也未必能感觉到。
