---
slug: "subarray-sum-equals-k"
title: "Count subarrays that sum to k using differences of prefix sums"
description: "When the array can contain negative numbers, keep a frequency map of earlier prefix sums."
---

## The problem

Count the **contiguous subarrays** whose elements add up to a given value `k`.

A subarray is an uninterrupted slice of the original array. For instance, `[1, 2, 3, 4]` has two subarrays of length three, `[1, 2, 3]` and `[2, 3, 4]`.

## Turn an interval into a difference

### What is a prefix sum?

For an array `nums`, define `sum[i]` as the total of the elements from the beginning of the array through index `i`.

```text
  sum[i] = nums[0] + nums[1] + ... + nums[i]
  ```

### What does a subarray sum look like?

The prefix `sum[j]` includes everything through index `j`. The earlier prefix `sum[i-1]` includes everything before index `i`. Subtracting the second from the first leaves exactly the elements from `i` through `j`.

```text
subarraySum(i, j) = sum[j] - sum[i-1]
```

We want the difference to equal `k`.

```text
sum[j] - sum[i-1] = k
```

Rearranging tells us which earlier prefix to look for.

```text
sum[i-1] = sum[j] - k
```

### Remember the frequency of each prefix

Use a hash map called `map`. Each key is a prefix sum and its value is the number of times that sum has occurred so far.

When we reach index `j`, look up `sum[j] - k`. Every previous occurrence gives a distinct starting position for a subarray ending at `j` with sum `k`. After counting those matches, record the current prefix sum.

## The algorithm

1. Start with the entry `(0, 1)`. The empty prefix has sum zero and occurs once, so subarrays beginning at index zero will count.
2. Walk through `nums`, maintaining the running sum `sum[j]`.
3. Compute `target = sum[j] - k`. Add the frequency of `target` to the answer if it is present in the map.
4. Increment the frequency of `sum[j]`. Looking up the target first avoids counting an empty interval when `k = 0`.
5. Return the count at the end of the scan.

## Java implementation

```java
import java.util.HashMap;

public class SubarraySumEqualsK {
    public int subarraySum(int[] nums, int k) {
        // Track the frequency of each prefix sum.
        HashMap<Integer, Integer> map = new HashMap<>();
        map.put(0, 1); // The empty prefix contributes one zero.

        int sum = 0; // Current prefix sum
        int count = 0; // Number of subarrays with sum k

        // Scan the array.
        for (int num : nums) {
            sum += num; // Update the prefix sum.

            // Look for an earlier prefix that gives a difference of k.
            int target = sum - k;
            if (map.containsKey(target)) {
                count += map.get(target); // Count every matching earlier prefix.
            }

            // Record the current prefix for subsequent positions.
            map.put(sum, map.getOrDefault(sum, 0) + 1);
        }

        return count;
    }

    public static void main(String[] args) {
        SubarraySumEqualsK solution = new SubarraySumEqualsK();

        // Example 1
        int[] nums1 = {1, 1, 1};
        int k1 = 2;
        System.out.println(solution.subarraySum(nums1, k1)); // Output: 2

        // Example 2
        int[] nums2 = {1, 2, 3};
        int k2 = 3;
        System.out.println(solution.subarraySum(nums2, k2)); // Output: 2
    }
}
```

## Walk through an example

Take `nums = [1, 2, 3]` and `k = 3`. Start with `sum = 0`, `count = 0` and `map = {0: 1}`.

1. Read `1`. The new sum is `0 + 1 = 1`. The target `1 - 3 = -2` is absent, so the count stays at zero. Update the map to `{0: 1, 1: 1}`.
2. Read `2`. The sum becomes `1 + 2 = 3`. The target `3 - 3 = 0` appears once. Set `count = 0 + 1 = 1` and update the map to `{0: 1, 1: 1, 3: 1}`.
3. Read `3`. The sum becomes `3 + 3 = 6`. The target `6 - 3 = 3` also appears once. Set `count = 1 + 1 = 2` and update the map to `{0: 1, 1: 1, 3: 1, 6: 1}`.

The final answer is **two**. The matching subarrays are `[1, 2]` and `[3]`.

## Complexity and when to use it

One pass with `O(1)` average-time hash map lookups and updates takes **`O(n)` expected time**. The map may store a different prefix for every position, using **`O(n)` extra space**.

The map saves us from recomputing sums for all possible starting positions. This is useful for large arrays and for problems that involve repeated lookups and updates of prefix sums. Negative numbers pose no special problem because the argument depends only on a difference between two sums.
