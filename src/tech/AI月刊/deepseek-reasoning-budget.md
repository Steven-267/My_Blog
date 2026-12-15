---
date: 2026-12-15
reviewMonth: "2026-08"
series: 月度手记
column: AI 应用
art: agent
cover: /art/ai/reasoning.jpg
experiment: deepseek-reasoning-budget.py
highlight: 需要更多推理预算，还是该先改解题顺序？在 1,000 组排班题里找到 13 个反例。
author: Steven267
isOriginal: true
title: DeepSeek V4-Pro 有了三档推理强度，排班题到底卡在哪一步？
description: 对 1,000 组有解的排班题，分别改变搜索上限和班次顺序。用独立校验器检查输出，解释为什么搜索耗尽也不能直接判定无解。
tag:
  - 月度手记
  - DeepSeek
  - 模型推理
  - 约束求解
  - Python
category:
  - 技术教程
---

有三个班次。早班小陈和小林都能上，午班只有小陈能上，晚班小林和小周都能上。每人只排一次。

照着名单从早到晚填，第一格随手写上小陈，第二格就卡住了。换个顺序，先把午班交给小陈，早班和晚班也就跟着定了。题目一个字没改，需要尝试的次数却变了。

2026 年 8 月 13 日，[DeepSeek 发布 V4-Pro 正式版](https://api-docs.deepseek.com/zh-cn/news/news260813/)，宣布 V4-Pro 和 V4-Flash 的思考模式提供 `low`、`high` 和 `max` 三档。碰到排班这类多约束题，我想先弄清楚，**多给一些思考空间，究竟是在补哪一步？** 有时确实要多试几条路。有时把最难安排的班次摆到前面，就能少走很多弯路。

## 一张看起来很整齐的错表

假设模型给出的早、午、晚班依次是小陈、小陈、小周。逐行核对，三个人选都在各自的可选名单里。把三行放在一起看，同一个人排了两次，小林没有班。

所以得先写清楚怎么判对。要有足够的班次、每个位置都有人、每个人恰好出现一次，而且当班的人必须在对应名单中。稍微放宽几个人的时段限制后，能满足这些条件的表可能有好几张，拿模型答案和预存的某一张逐字比较，会把别的可行解误判成错。

这正好是一个简化的[指派问题](https://developers.google.com/optimization/assignment/assignment_example)。先不考虑工时、偏好和公平性，只检验能不能排出来。这样每一次尝试有没有帮上忙，都可以交给程序核对。

## 把搜索上限和解题顺序分开测

我做了一个 Python 对照实验。先把九个人随机排列，给九个班次各放一个人，确保题目有解。然后每个班次对其他人分别以 30% 的概率开放。程序只看最后的可选名单，看不到生成时的安排。

搜索时，每把一个还没用过的人放到一个班次，记一次尝试。走进死胡同就撤回上一步，换下一个候选人。成功排满九个班次就提前结束。因此上限设成 9 时，第一次选错就没有多余机会补救。

两组实验共用同一批题。第一组按班次原顺序填，第二组开头按候选人数从少到多排一次。这借用了[优先选择剩余可选项最少的变量](https://inst.eecs.berkeley.edu/~cs188/textbook/csp/ordering.html)的思路，做了简化。标准做法可以在每一步重新计算剩下的人选，这里的顺序在搜索开始后保持固定。

下面整段保存为 `shifts.py`，用 `python3 shifts.py` 运行。**9、48、512 是为观察回溯设计的尝试次数，和厂商的三档参数没有数值对应关系。** 实验没有调用模型 API，也无法观察模型内部如何推理。

```python
from random import Random
from math import ceil

n = 9
people = set(range(n))
rnd = Random(813)

def instance():
    plan = rnd.sample(range(n), n)
    return [[p for p in range(n) if p == assigned or rnd.random() < .30]
            for assigned in plan]

def solve(slots, budget, fewest):
    order = list(range(n))
    if fewest:
        order.sort(key=lambda i: len(slots[i]))
    steps = 0

    def visit(plan):
        nonlocal steps
        if len(plan) == n:
            return plan
        for p in slots[order[len(plan)]]:
            if steps >= budget:
                return None
            if p in plan:
                continue
            steps += 1
            result = visit(plan + [p])
            if result is not None:
                return result

    chosen = visit([])
    if chosen is None:
        return None, steps
    plan = [None] * n
    for i, p in zip(order, chosen):
        plan[i] = p
    return plan, steps

def valid(slots, plan):
    return (plan is not None and len(plan) == n and set(plan) == people
            and all(p in s for p, s in zip(plan, slots)))

tasks = [instance() for _ in range(1000)]
for fewest in (False, True):
    for budget in (9, 48, 512):
        solved, costs = 0, []
        for slots in tasks:
            plan, steps = solve(slots, budget, fewest)
            assert steps <= budget
            if plan is not None:
                assert valid(slots, plan)
                solved += 1
            costs.append(steps)
        p95 = sorted(costs)[ceil(.95 * len(costs)) - 1]
        print(fewest, budget, solved, sum(costs), p95)

# 找出新顺序反而解不出的题，编号从 1 开始
losses = []
for i, slots in enumerate(tasks, 1):
    a, _ = solve(slots, 48, False)
    b, _ = solve(slots, 48, True)
    if valid(slots, a) and b is None:
        losses.append(i)
print(len(losses), losses[0] if losses else None)
```

## 同样能试 48 次，多解出 191 组

我用 Python 3.14.5 跑出的结果如下。每种设置都跑了 1,000 组。最后一列把所有题的尝试次数从小到大排序，取第 950 个数，包含耗尽预算的题。

| 班次顺序 | 尝试上限 | 通过校验的组数 | 总尝试次数 | P95 尝试次数 |
| --- | ---: | ---: | ---: | ---: |
| 原顺序 | 9 | 177 | 9,000 | 9 |
| 原顺序 | 48 | 783 | 23,927 | 48 |
| 原顺序 | 512 | 992 | 43,029 | 163 |
| 候选少的优先 | 9 | 454 | 9,000 | 9 |
| 候选少的优先 | 48 | 974 | 13,672 | 37 |
| 候选少的优先 | 512 | 1,000 | 15,108 | 37 |

<figure class="lab-plot">
  <a :href="$withBase('/art/ai/reasoning.svg')" target="_blank" rel="noopener">
    <img :src="$withBase('/art/ai/reasoning.svg')" loading="lazy" width="760" height="532" alt="先排最难的班次，还是给搜索更多步？"/>
  </a>
  <figcaption>每个预算分别跑 1,000 组排班题。固定最多尝试 48 次，改变顺序就能多解出 191 组。</figcaption>
</figure>

把上限从 48 放宽到 512，原顺序多解了 209 组，说明确实有一批题需要更多搜索空间。再横着看 48 次这档，换个填表顺序，通过数从 783 变成 974，总尝试次数反而少了 10,255 次。这里统计的是安置动作，排序和检查名单也需要时间，不能直接把差额换算成耗时或模型用量。

最后两行的 P95 都是 37，结果却相差 26 组。只盯着一个分位数，很容易漏掉那些确实需要更多尝试的题。

## 把那 13 组退步的题捞出来

脚本最后打印 `13 75`。在 48 次的限制下，有 13 组题按原顺序能解，换了顺序却没解出来。第一个反例是第 75 组。把 `tasks[74]` 单独拿出来跑，原顺序 9 次就成功了，新顺序要放宽上限才看得到答案，一共试了 79 次。

这也是我会保留逐题结果的原因。总数多了 191 组，实际是救回了 204 组，又丢了 13 组。若这 13 组恰好集中在某种特殊班次上，平均值再好看也得单独处理。

真要测三档推理强度，可以固定模型版本、题目和输出格式，把原顺序和候选少的顺序分别交给每一档，多跑几轮。打乱班次时一定保留原始编号，校验时再还原。单独记录格式解析失败、违反约束、没有给出方案和通过校验这几类结果。只有明确排除了解析和输入问题，才值得讨论提高思考强度能救回哪些题。

还有一条边界。这个实验里每道题都预埋了可行解，搜索耗尽只说明没找到。真实排班中，若两个班都只能由小陈来上，且他只能上一班，才有了能拿给用户看的冲突证据。涉及这类硬约束，我会让模型负责提取规则和解释冲突，把最终可行性判断留给求解器。
