---
date: 2027-01-12
column: 算法笔记
art: algorithm
title: 滑动窗口最大值，队列里该留哪个相等的数？
description: 用两个 5 和一个 1 看懂单调队列的相等处理，再用 Java 穷举 317,388 个窗口，分别核对最大值第一次和最后一次出现的位置。
category:
  - 算法
tag:
  - 滑动窗口
  - 单调队列
  - Java
---

[以前那篇滑动窗口最大值题解](https://steven-267.github.io/My_Blog/leetcode/子串/滑动窗口最大值.html)里，队尾的值小于新值时，我会把它弹出去。代码用的是 `<`。如果多写一个等号，改成 `<=`，还能过吗？

**队列里存下标，两种写法都能过[原题](https://leetcode.com/problems/sliding-window-maximum/description/)。** 如果还想标出最大值出现的位置，这个等号就值得单独看一眼了。

## 先把两个 5 分开

假设每分钟记一次接口耗时，连续三次记录是 `[5, 5, 1]`，看最近两分钟的峰值。用下标 0、1、2 区分采样时刻。前两个点一样高，图表上的标注该落在哪个点？

| 窗口下标 | 窗口里的值 | 最大值 | 第一次出现 | 最后一次出现 |
| --- | --- | --- | --- | --- |
| 0 到 1 | `[5, 5]` | 5 | 0 | 1 |
| 1 到 2 | `[5, 1]` | 5 | 1 | 1 |

如果产品关心的是窗口里最早什么时候达到峰值，标注应该从 0 移到 1。若要标记最近一次峰值，两个窗口都应该指向 1。只断言结果为 `[5, 5]`，这两种需求换着写都能通过测试。

## 等号改变了谁排在前面

下面两列都存**下标**。每一步先从队首移除过期项，再从队尾淘汰候选，最后放入新下标。

| 新读到的元素 | 队尾值小于新值才弹出 | 队尾值小于或等于新值就弹出 |
| --- | --- | --- |
| `a[0] = 5` | `[0]` | `[0]` |
| `a[1] = 5` | `[0, 1]` | `[1]` |
| `a[2] = 1` | `[1, 2]` | `[1, 2]` |

观察第二行。用 `<` 时，两个 5 都留下来，先进入窗口的排在前面。它过期后，第二个 5 才接班。队列对应的数值允许相等，准确地说是单调不增。

用 `<=` 时，第二个 5 一来，第一个 5 就出队了。为什么可以放心删？窗口只往右走，从现在起，凡是还能看见第一个 5 的窗口，也一定看得见第二个 5。后者一样大，过期更晚。只问峰值大小或最近的峰值位置时，留着旧下标已经没有用了。

## 换成只存数值，反例就出现了

有一种省事的改法，队列里直接放数值。每次左边滑出去的数恰好等于队首，就把队首也删掉。如果队尾仍然用 `<=` 去重，再跑一次刚才的数组。

1. 两个 5 入队后，队列只剩一个 `[5]`，代表下标 1。
2. 窗口右移，下标 0 的 5 离开。按数值比较，队首也是 5，于是把下标 1 的候选误删了。
3. 新来的 1 入队，第二个窗口算出的最大值成了 1。

只存值也能做对。用 `<` 保留重复项，每次过期只删一份，或给相等的值额外记次数。这里我更愿意直接存下标，判断过期只要比较它和窗口左边界，还能随时查到峰值时间。

## 写个 Java 程序，把两种规则都验一遍

对拍就是把待测算法和一份容易核对的朴素实现放在一起，逐个输入比较答案。为了让相等的情况多出现几次，这次只用 `-1、0、1` 三个数，枚举长度 1 到 8 的所有数组，再试遍每个合法窗口大小。

代码里的 `code` 是一个三进制计数器。依次取出它的每一位，减去 1，就正好得到三种备选值。长度固定为 `n`，高位不足的地方补 0，这样既能覆盖重复值，也能覆盖开头或结尾连续出现负数的情况。

朴素实现先扫描窗口找到最大值，再分别从左、右两端寻找它的位置。这样就不用在两套代码里重复写同一条带等号的判断了。

```java
import java.util.ArrayDeque;
import java.util.Arrays;

public class DequeCheck {
    static int[] positions(int[] a, int k, boolean latest) {
        if (k < 1 || k > a.length) throw new IllegalArgumentException();
        ArrayDeque<Integer> q = new ArrayDeque<>();
        int[] out = new int[a.length - k + 1];
        for (int i = 0; i < a.length; i++) {
            int left = i - k + 1;
            if (!q.isEmpty() && q.getFirst() < left) q.removeFirst();
            while (!q.isEmpty()) {
                int tail = a[q.getLast()];
                if (latest ? tail <= a[i] : tail < a[i]) q.removeLast();
                else break;
            }
            q.addLast(i);
            if (left >= 0) out[left] = q.getFirst();
        }
        return out;
    }

    public static void main(String[] args) {
        int windows = 0, ties = 0;
        for (int n = 1, count = 3; n <= 8; n++, count *= 3) {
            for (int code = 0; code < count; code++) {
                int[] a = new int[n];
                int x = code;
                for (int i = 0; i < n; i++, x /= 3) a[i] = x % 3 - 1;

                for (int k = 1; k <= n; k++) {
                    int[] first = positions(a, k, false);
                    int[] last = positions(a, k, true);
                    for (int l = 0; l <= n - k; l++) {
                        int max = a[l];
                        for (int j = l + 1; j < l + k; j++) {
                            max = Math.max(max, a[j]);
                        }
                        int lo = l, hi = l + k - 1;
                        while (a[lo] != max) lo++;
                        while (a[hi] != max) hi--;
                        if (first[l] != lo || last[l] != hi) {
                            throw new AssertionError(Arrays.toString(a)
                                + " k=" + k + " left=" + l);
                        }
                        windows++;
                        if (lo != hi) ties++;
                    }
                }
            }
        }
        System.out.println("windows=" + windows + ", ties=" + ties);
    }
}
```

保存为 `DequeCheck.java`，执行 `javac DequeCheck.java && java DequeCheck`。我分别在 JDK 8、11 和 17 上跑了一遍，三次输出相同。

```text
windows=317388, ties=128142
```

长度为 `n` 的数组，窗口大小从 1 试到 `n`，一共会检查 `n + (n - 1) + … + 1` 个窗口。9,840 个数组合计 317,388 个窗口。其中 128,142 个窗口里，最大值至少出现了两次。这个比例来自刻意缩小的取值范围，适合测试相等分支，不能拿来估计真实监控数据里有多少峰值重复。

还有个小差别。如果连续读到的数全部相等，窗口填满后，`<` 会保留 `k` 个下标，`<=` 只留一个。换成严格递减的数组，两种写法都得留下 `k` 个下标。每个下标只入队一次、最多出队一次，配合 [ArrayDeque 的首尾操作](https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/ArrayDeque.html)，单次跑完整个数组的总时间是 `O(n)`，不算输出数组的额外空间最坏是 `O(k)`。

下回看到单调队列里的等号，可以先写一个只有两个相同数字的测试，明确要返回哪一个下标。需求一旦写进断言，比较符就很好选了。
