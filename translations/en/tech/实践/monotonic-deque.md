---
slug: monotonic-deque
title: "Sliding window maximum: which of two equal values should the deque keep?"
description: "Two 5s and a 1 reveal how a monotonic deque handles ties. A Java program checks the first and last positions of the maximum across 317,388 windows."
---

In [my earlier sliding window maximum solution](./sliding-window-maximum.html), I removed an element from the back of the deque when its value was smaller than the incoming value. The code used `<`. Would it still pass if I added an equals sign and used `<=`?

**If the deque stores indices, both versions pass [the original problem](https://leetcode.com/problems/sliding-window-maximum/description/).** The equals sign is worth a closer look when you also want to mark where the maximum occurred.

## Tell the two 5s apart

Suppose we record an endpoint’s latency once a minute. Three consecutive readings are `[5, 5, 1]`, and we want the peak over the last two minutes. Indices 0, 1 and 2 identify the sampling times. The first two points are equally high. Where should the chart put the marker?

| Window indices | Values | Maximum | First occurrence | Last occurrence |
| --- | --- | --- | --- | --- |
| 0 to 1 | `[5, 5]` | 5 | 0 | 1 |
| 1 to 2 | `[5, 1]` | 5 | 1 | 1 |

If the chart should show when the window first reached its peak, the marker moves from 0 to 1. If it should show the most recent peak, both windows point to 1. A test that only asserts `[5, 5]` would pass even if you implemented the wrong requirement.

## How equality changes the order

Both columns below store **indices**. Each step removes expired entries from the front, discards weaker candidates from the back, then adds the incoming index.

| Incoming element | Pop if the back value is smaller | Pop if the back value is smaller or equal |
| --- | --- | --- |
| `a[0] = 5` | `[0]` | `[0]` |
| `a[1] = 5` | `[0, 1]` | `[1]` |
| `a[2] = 1` | `[1, 2]` | `[1, 2]` |

Look at the second row. With `<`, both 5s stay in the deque, the earlier one in front. The second takes over once the first expires. The values at the stored indices can be equal, so the precise term for their order is *non-increasing*.

With `<=`, the first 5 leaves as soon as the second arrives. Why is that safe? The window moves only to the right. From now on, every window that still contains the first 5 must also contain the second. The newer value is just as large and expires later. If we only need the maximum value or the most recent peak, the older index has nothing left to contribute.

## A counterexample when the deque stores only values

A tempting shortcut is to put the values directly into the deque. Whenever the outgoing value on the left equals the front of the deque, pop the front too. Keep using `<=` at the back to remove duplicates and run the same array again.

1. After both 5s have arrived, the deque contains just `[5]`, representing index 1.
2. The window slides right and the 5 at index 0 leaves. Comparing by value, we see a 5 at the front and accidentally remove the candidate at index 1.
3. The incoming 1 enters the deque, and the second window now reports a maximum of 1.

A values-only deque can work. Use `<` to keep duplicate entries and remove just one copy as it expires, or track a count for each group of equal values. I prefer storing indices here. Checking expiration takes a single comparison with the window’s left edge, and I always know when the peak occurred.

## Check both policies with Java

For each input, we’ll compare the algorithm against a simple reference implementation that’s easy to verify. To create plenty of ties, I limited the possible values to `-1`, `0` and `1`. I enumerated every array of length 1 through 8, then tried every valid window size.

The variable `code` is a base-three counter. Extract each digit and subtract 1 to get one of the three possible values. For length `n`, treat missing high digits as zeros. This covers both repeated values and runs of negative numbers at the beginning or end.

The reference implementation first scans the window to find the maximum, then searches for its position from each end. That way the two implementations don’t share the very comparison we’re trying to test.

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

Save it as `DequeCheck.java` and run `javac DequeCheck.java && java DequeCheck`. I ran it on JDK 8, 11 and 17. All three printed the same result.

```text
windows=317388, ties=128142
```

For an array of length `n`, trying window sizes 1 through `n` checks `n + (n - 1) + … + 1` windows. The 9,840 arrays gave us 317,388 windows in total. In 128,142 of them, the maximum appeared at least twice. The deliberately small input range makes this a good way to exercise the equality branch. It tells us little about the frequency of tied peaks in real monitoring data.

There’s one more difference. If all incoming values are equal, once the window fills, `<` keeps `k` indices and `<=` keeps only one. On a strictly decreasing array, both versions need all `k` indices. Each index enters once and leaves at most once. With [ArrayDeque’s operations at both ends](https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/ArrayDeque.html), one pass over the array takes `O(n)` time and at worst `O(k)` extra space, excluding the output array.

Next time you’re deciding whether to include the equals sign in a monotonic deque, write a test with just two equal numbers and specify the index you want back. Once that requirement is in the assertion, the comparison is easy to choose.
