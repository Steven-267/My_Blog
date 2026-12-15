---
date: 2026-12-15
series: 编程实验
reviewMonth: "2026-05"
column: 后端开发
art: java
title: 十元分三份，报价单上少掉的一分钱去了哪儿？
description: 用 Java 拆开三种金额问题，看看 0.1 的输入误差、10.0 的相等判断和三行报价的舍入尾差各自应该在哪里处理。
category:
  - 后端
tag:
  - 编程实验
  - Java
  - BigDecimal
  - 舍入
author: Steven267
isOriginal: true
---

报价单上有三行商品，需要均摊一笔 10 元的包装费。代码全程用了 `BigDecimal`，每行都按要求保留两位小数。可把三行加起来，只有 9.99 元。

既然少了一分，给最后一行补一分行不行？把包装费换成 10.01 元试试。每行四舍五入得到 3.34 元，合计 10.02 元。这次得往回扣一分。

问题出在做除法的那一刻。每一行都向最接近的分取整，三行的舍入方向却可能完全相同。

## 把输入、比较和分摊放在一起跑

把下面的代码存为 `SplitPrice.java`，在 JDK 11 或 17 下执行 `java SplitPrice.java`。先看前两行，再看最后三行中竖线左右的差别。

```java
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Arrays;

public class SplitPrice {
    static BigDecimal[] split(BigDecimal total, int n) {
        if (n <= 0 || total.signum() < 0) throw new IllegalArgumentException();
        long cents = total.movePointRight(2).longValueExact();
        long base = cents / n;
        long extra = cents % n;
        BigDecimal[] parts = new BigDecimal[n];
        for (int i = 0; i < n; i++) {
            parts[i] = BigDecimal.valueOf(base + (i < extra ? 1 : 0), 2);
        }
        return parts;
    }

    public static void main(String[] args) {
        var tenth = new BigDecimal("0.1");
        System.out.println(new BigDecimal(0.1).compareTo(tenth));
        var a = new BigDecimal("10.0");
        var b = new BigDecimal("10.00");
        System.out.println(a.equals(b) + " " + a.compareTo(b));

        var three = BigDecimal.valueOf(3);
        for (String input : new String[]{"10.00", "10.01", "0.02"}) {
            var total = new BigDecimal(input);
            var rounded = total.divide(three, 2, RoundingMode.HALF_UP);
            var parts = split(total, 3);
            var sum = Arrays.stream(parts).reduce(BigDecimal.ZERO, BigDecimal::add);
            System.out.println(input + " -> " + rounded.multiply(three)
                    + " | " + Arrays.toString(parts) + " = " + sum);
            if (sum.compareTo(total) != 0) throw new AssertionError(input);
        }
    }
}
```

```text
1
false 0
10.00 -> 9.99 | [3.34, 3.33, 3.33] = 10.00
10.01 -> 10.02 | [3.34, 3.34, 3.33] = 10.01
0.02 -> 0.03 | [0.01, 0.01, 0.00] = 0.02
```

## 第一行的 1 从哪来？

`compareTo` 返回正数，说明 `new BigDecimal(0.1)` 比 `new BigDecimal("0.1")` 稍大。

差异在进入构造方法之前就有了。Java 把字面量 `0.1` 当作 `double`，用有限的二进制位只能存下一个接近它的数。[BigDecimal 的 double 构造方法](https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/math/BigDecimal.html) 会忠实地保留那个值，连偏差也一起保留。

如果接口收到的原始价格是十进制文本，就直接从文本构造。先转成 `double` 做一轮加减，再换回 `BigDecimal`，这时已经很难分清哪些小数位来自报价，哪些来自计算误差。

## 10.0 和 10.00 算不算同一个价格？

第二行同时给了两个答案。`equals` 会检查数值和小数位数，`10.0` 与 `10.00` 的小数位数分别为 1 和 2，所以返回 `false`。[compareTo](https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/math/BigDecimal.html#compareTo(java.math.BigDecimal)) 只比较数值，结果是 0。

核对明细合计和订单总价时，我会用 `sum.compareTo(total) == 0`。如果接口另有要求，报价必须**写成**两位小数，那就单独验证输入格式。金额是否相等和输入是否合规是两项检查。

## 把余数当成待分配的分

看输出的竖线左边。这里先算每行金额，按 [HALF_UP](https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/math/RoundingMode.html#HALF_UP) 舍入，再乘以行数。哪怕除法中间多留十位小数，只要最终把同一份两位小数复制三次，以分计的合计金额就必然是 3 的倍数。1000 分做不到。

右边的做法换了计算顺序。先把总价转换成整数分，算出每行都能拿到多少，再把余数按顺序一分一分发出去。

- 1000 分除以 3，商 333，余 1。第一行拿 334 分，后两行各拿 333 分。
- 1001 分除以 3，商 333，余 2。前两行各多拿一分。
- 只有 2 分时，第三行拿到零。三行依然准确合计为 2 分。

把所有尾差塞给最后一行，还有个更隐蔽的风险。假设只有 3 分，却有 5 行要分。每行分到 0.6 分，前四行各自四舍五入拿走 1 分，最后一行就得记成负 1 分。先分整数再发余数，得到的是 1、1、1、0、0，每行之间最多差 1 分。

这里约定总金额非负、最小单位为分、各行等权。转换时用 [longValueExact()](https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/math/BigDecimal.html#longValueExact())，像 1.005 元这样的输入会留下半分，程序会抛出异常，交给上游决定如何舍入。

还有个实现细节值得单独测。代码把余数优先分给排在前面的明细。假如第一次报价按商品编号排，下一次按商品名称排，同一分钱就可能换到另一行。需要重算时，先约定稳定的明细顺序，例如按唯一的行号升序排列。这样除了总价对得上，每一行的结果也能复现。
