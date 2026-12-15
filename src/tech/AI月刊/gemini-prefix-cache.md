---
date: 2026-12-15
reviewMonth: "2026-05"
series: 月度手记
column: AI 应用
art: agent
cover: /art/ai/prefix.jpg
experiment: gemini-prefix-cache.py
highlight: 在手册前面多写一行时间，为什么可能让整本手册都得重新计算？
author: Steven267
isOriginal: true
title: 从 Gemini 3.5 Flash 看前缀缓存，为什么更短的提示词反而可能更贵？
description: 同样的手册、十二轮工具结果，只换一个时间戳的位置，再试两种摘要节奏。算一算每轮重复发送了什么，以及把请求写短为什么反而可能多付钱。
tag:
  - 月度手记
  - Gemini
  - 上下文缓存
  - Agent
  - Python
category:
  - 技术教程
---

假设要给一家书店做选书助手。店员先问某本书还有没有货，然后查另外两家分店，接着要同一作者的其他作品。助手每查一次库存，就把选书规则、库存接口说明和已经看到的结果交给模型，决定下一步做什么。

开发时我会很自然地在提示词开头加一句“当前时间”。查库存需要知道数据有多新，这句话也方便排查问题。偏偏这样一个小改动，可能让后面整本手册失去复用的机会。

2026 年 5 月 19 日，Google 在 I/O 上[发布 Gemini 3.5 Flash](https://blog.google/innovation-and-ai/models-and-research/gemini-models/gemini-3-5/)。发布文中有个细节值得后端开发者留意。Google 介绍了 Salesforce 在多轮工具调用里让多个子任务保留上下文的用法。一次回答拆成多次调用后，衡量输入的单位也该跟着变。只看最后一轮请求有多长，容易漏掉前十一轮一再提交的材料。

## 缓存会在什么地方停下？

按 Google 的[上下文缓存说明](https://ai.google.dev/gemini-api/docs/caching?generate-content=true)，隐式缓存可以复用匹配的输入前缀。这里的“前缀”有方向。假设先后两次输入都是四段材料。

```text
第一轮   时间 A  | 选书规则 | 库存接口说明 | 第一份结果
第二轮   时间 B  | 选书规则 | 库存接口说明 | 第一份结果 | 第二份结果
```

从左向右看，第一个不同的位置出现在时间里。后面三段虽然相同，也接不上前面的连续匹配。把每次请求都变化的时间移到最后，第二轮就有机会复用前三段。

实际接口会安排系统指令、工具定义和消息的顺序。这里讨论的是应用能控制的文本布局。调整 JSON 对象里几个字段的顺序，未必会改变模型真正见到的输入顺序。

## 用十二轮请求比较四种写法

这次实验给每个输入单元分配一个三元组，记录来源、版本和位置。同一份材料在不同轮次里保持相同的编号。手册固定占 2048 个单元，每轮追加 512 个单元的结果，当前时间占一个。假定一份旧记录的摘要能压到 128 个单元。

前两组保存完整历史，区别只有时间放在开头还是结尾。第三组每轮保留最新两份原文，更早的内容滚动改写成一份摘要。第四组等到攒满三份结果，再在下一次请求前把旧内容一起压缩。

把下面的代码保存为 `prefix.py`，用 Python 3 运行即可。无需 API 密钥。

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

我把相邻两轮从开头逐项相等的部分记为公共前缀。首次调用没有上一轮，公共前缀计零。其余部分全部记入“前缀以外”，其中也包括重复出现、但位置已经变动的旧材料。

| 输入布局 | 累计输入 | 公共前缀合计 | 前缀以外 | 单轮峰值 |
| --- | ---: | ---: | ---: | ---: |
| 时间放开头 | 64524 | 0 | 64524 | 8193 |
| 时间放末尾，逐轮追加 | 64524 | 56320 | 8204 | 8193 |
| 逐轮改写摘要 | 37644 | 23040 | 14604 | 3201 |
| 每三轮更新摘要 | 38028 | 29440 | 8588 | 3713 |

<figure class="lab-plot">
  <a :href="$withBase('/art/ai/prefix.svg')" target="_blank" rel="noopener">
    <img :src="$withBase('/art/ai/prefix.svg')" loading="lazy" width="760" height="464" alt="更短的输入，也可能有更多内容要重算"/>
  </a>
  <figcaption>12 轮模拟中，逐轮改写摘要比三轮更新少发了 384 个单元，却多出 6,016 个非前缀单元。</figcaption>
</figure>

第一组的零来自一个刻意的假设，时间标记整个单元都变了。真实日期字符串往往还有相同的年月日，公共前缀可能短到几个词。表中的单位是本地构造的数据单元。实验没有调用 Gemini，数字不能当作实际 token 数或缓存命中量。

## 最短的请求，为什么还可能更贵？

看最后两行。逐轮摘要少发了 384 个单元，前缀以外的部分却多了 6016 个。原因就藏在第四次请求里。

逐轮改写时，上次的摘要描述第一份结果，这次变成前两份。摘要版本一变，匹配走到手册末尾就停了。每三轮更新一次，也会在这次调用里付出重写的代价，但接下来的两次调用都能沿用刚才那份摘要。

可以给这笔账加一个变量。假设前缀以外的单元成本为 1，公共前缀单元的平均成本为 `r`，其中已经考虑可能没命中的情况。代入表中的数据，就能算出两种摘要策略的成本差。

```text
逐轮摘要 − 三轮摘要
= (14604 + 23040 × r) − (8588 + 29440 × r)
= 6016 − 6400 × r
```

只要 `r` 低于 0.94，在这组输入里，三轮更新一次就有优势。若完全没有缓存收益，`r` 等于 1，逐轮摘要又凭更小的输入量胜出。**0.94 是这组假设下算出的分界点。** 真要做选型，还得加上每次生成摘要的成本，并验证摘要有没有丢失店员指定的版次、分店和库存时间。

<Tradeoff experiment="prefix" />

## 上线时我会留哪几条记录？

先在同一模型、同一工具集下回放两组相同的问答。记录每轮的输入量、接口实际返回的缓存量、首个输出的等待时间，以及最终选书是否符合条件。使用 `generateContent` 时可以查看 `usageMetadata.cachedContentTokenCount`。缓存有模型门槛，还受路由和淘汰影响，不能把本地相同的前缀直接算进节省金额。

再把库存状态和查询时间绑定在同一份工具结果里。稳定的选书手册可以复用，昨天查到的库存能不能继续用，得按业务时效另行判断。命中缓存只说明这段输入以前处理过，书架上还剩几本依然得查。

补充一个复现细节。Google 的[模型页](https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash)已将 3.5 Flash 标成弃用。回放这类历史工作流时，要记录实际响应的模型版本，别把旧型号名称当成同一次实验环境。
