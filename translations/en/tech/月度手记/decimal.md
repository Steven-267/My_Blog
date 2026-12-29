---
slug: decimal
title: "Splitting ten yuan three ways: where did the missing cent go?"
description: "Three Java examples separate input precision, equality and rounding. See why 0.1 can drift, why 10.0 and 10.00 compare differently and why three line items can miss the total."
---

A quote has three line items. We need to split a packaging fee of 10 yuan evenly across them. The code uses `BigDecimal` throughout, and every line has the required two decimal places. Add up the three lines, though, and the total is only 9.99 yuan.

Can we just add the missing cent to the last line? Try a packaging fee of 10.01 yuan. Each share rounds to 3.34 yuan, giving a total of 10.02 yuan. This time we’d need to take a cent away.

The problem starts when we divide the fee. We round each line to the nearest cent, and all three lines can round in the same direction.

## Run the input, comparison and allocation examples together

Save the code as `SplitPrice.java` and run `java SplitPrice.java` with JDK 11 or 17. Read the first two lines of output, then compare the amounts on either side of the vertical bar in each of the last three lines.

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

## Where did the 1 on the first line come from?

A positive result from `compareTo` tells us that `new BigDecimal(0.1)` is slightly larger than `new BigDecimal("0.1")`.

The difference is already there before the constructor runs. Java treats the literal `0.1` as a `double`. A finite number of binary digits can only approximate that value. The [BigDecimal constructor that takes a double](https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/math/BigDecimal.html) faithfully preserves the value it receives, including the error.

If your API receives the original price as decimal text, construct the amount directly from that text. Once you’ve converted it to `double`, done some arithmetic and converted it back to `BigDecimal`, it’s hard to tell which digits came from the quote and which came from the calculation.

## Are 10.0 and 10.00 the same price?

The second line gives two answers. The `equals` method checks both value and scale. Here `10.0` has a scale of 1 and `10.00` has a scale of 2, so it returns `false`. The [compareTo method](https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/math/BigDecimal.html#compareTo(java.math.BigDecimal)) compares the numeric values alone and returns 0.

When reconciling line items against an order total, I use `sum.compareTo(total) == 0`. If the API also requires the price to be **written** with two decimal places, validate the input format separately. Equality and formatting are two different checks.

## Treat the remainder as cents still to allocate

Look to the left of each vertical bar in the output. The code computes one share, rounds it with [HALF_UP](https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/math/RoundingMode.html#HALF_UP) and multiplies by the number of lines. Even if you kept ten extra decimal places during division, three copies of the same two-decimal amount would always add up to a multiple of 3 cents. You can’t get 1,000 cents that way.

On the right, the order of operations changes. Convert the total to whole cents first. Work out how many cents every line can receive, then distribute the remainder one cent at a time in order.

- Dividing 1,000 cents by 3 gives 333 with 1 left over. The first line gets 334 cents. The other two get 333 each.
- Dividing 1,001 cents by 3 gives 333 with 2 left over. The first two lines each get an extra cent.
- With just 2 cents, the third line gets zero. The three lines still add up to exactly 2 cents.

Putting every rounding adjustment on the last line carries a subtler risk. Suppose we have 3 cents to split across 5 lines. Each share is 0.6 cents. The first four lines each round up to 1 cent, leaving the last line with negative 1 cent. Dividing the whole cents first and allocating the remainder gives 1, 1, 1, 0, 0. No two lines differ by more than 1 cent.

This example assumes a nonnegative total, a smallest unit of one cent (one fen), and equal weights for all lines. It uses [longValueExact()](https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/math/BigDecimal.html#longValueExact()) for conversion. An amount like 1.005 yuan leaves half a cent, so the method throws an exception and lets the caller decide how to round.

One implementation detail deserves its own test. The code gives the extra cents to earlier items first. If you sort one quote by product ID and the next by product name, the same cent may move to a different line. Agree on a stable order before recalculating, such as ascending unique line number. Then you can reproduce both the total and every line item.
