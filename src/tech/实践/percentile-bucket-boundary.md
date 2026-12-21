---
date: 2026-12-19
revised: 2026-12-21
revisionNote: Netflix 已将修复和回归测试合入主分支，文末补充了合并记录。
releaseTime: "01:11"
column: 开源实践
art: java
cover: /art/engineering/percentile-boundary.svg
coverAlt: 输入值 15 对照相邻桶上界 14、16 和 21，原索引选择 21，限制到组边界后选择 16。
title: 输入 15，为什么进了上界为 21 的直方图桶？
description: 从 4 的幂次分组和整数步长出发，定位 PercentileBuckets 漏掉上界 16 的边界错误，并用回归测试验证修复。
category:
  - 后端
tag:
  - Java
  - 监控
  - 测试
  - 开源贡献
author: Steven267
isOriginal: true
---

直方图常用一组固定上界压缩观测值。比如延迟 15 毫秒，应该进入上界为 16 的桶。Netflix Spectator 的 `PercentileBuckets` 却把它映射到了 21。

这不是数据丢失，而是索引越过了一组桶的末尾。要看清原因，先把相关上界列出来：

```text
..., 12, 13, 14, 16, 21, 26, ...
```

这里采用左闭右开区间。除最大值落在末桶外，查找时要选严格大于输入的第一个上界。因此 14 和 15 都应返回 16，16 才进入上界为 21 的桶。原实现对 14 返回 16，却让 15 提前进入了下一个桶。

## 桶值是怎么生成的？

Spectator 使用稀疏的桶值，较大的数值间隔会变宽。每组从 4 的幂开始，步长取整为 `base / 3`。以 `base = 4` 为例，步长是 1，这组上界一直生成到 14，下一组从 16 开始。

```text
base = 4
delta = base / 3 = 1
本组上界：4, 5, 6, ... 13, 14
下一组起点：16
```

映射输入时，代码根据当前幂次找到这一组在数组里的起始索引，再按整数步长算偏移。对输入 15 而言，

```text
offset = (15 - 4) / 1 = 11
```

这个偏移已经超出 `4` 这一组的有效范围。旧代码只把偏移加到组起始索引上，结果落在后面一个桶，取到上界 21。

## 怎样限制索引？

修复保留原来的桶数组，只在算出目标索引后把它限制到下一组的起始位置：

```java
int power = shift / 2;
int candidate = POWER_OF_4_INDEX[power]
    + offset + 1;
int next = POWER_OF_4_INDEX[power + 1];
return Math.min(candidate, next);
```

对于 `base = 4` 这一组，下一组从桶数组下标 14 开始。输入 15 算出的候选下标是 15，取较小值后回到 14，对应桶上界 16。桶的定义没有变，变的是越过组边界时的索引。

最高一组也需要一个边界。它后面没有更高的 4 的幂，初始化时便把最后一个桶的下标追加到索引表中。这样最高一组仍可用同一条上限逻辑，而且 `Long.MAX_VALUE` 继续映射到末尾桶。

## 用所有桶边界写回归测试

原有的随机测试检查 `v <= bucket(v)`。即使 15 被分到 21，这个断言也成立。哪怕再加一条单调性检查，14、15、16 对应的 16、21、21 仍然不会下降。真正要检验的是，输入能否落进更靠前的桶。

只测试一个输入会漏掉其他组的整除余数。测试遍历全部桶上界，检查下界和上界前一个整数都映射回当前上界：

```java
long lower = 0;
for (long upper : PercentileBuckets
    .asArray()) {
  assertEquals(
      upper,
      PercentileBuckets
          .bucket(lower));
  assertEquals(
      upper,
      PercentileBuckets
          .bucket(upper - 1));
  lower = upper;
}
```

新测试在原实现上于 16 这个桶边界失败，`bucket(15)` 得到 21，预期是 16。修复后，`PercentileBucketsTest` 的 12 项用例全部通过；API 模块的 JUnit 扫描有 1,717 项通过、14 项中止和 1 项跳过，没有失败。完整 Gradle 任务要求 JDK 25，本机未安装该版本，所以没有完成全仓 Gradle 构建。

2026 年 12 月 21 日，Netflix 将 [Spectator #1363](https://github.com/Netflix/spectator/pull/1363) 合入了 `main`。在[合并提交](https://github.com/Netflix/spectator/commit/f34bfdcf02b3f98543805bd3a1718b17b8be9523)里可以看到这次改动的两部分。生产代码限制候选下标，测试则逐个检查桶的两端，让输入 15 这样的边界值也有机会暴露错误。
