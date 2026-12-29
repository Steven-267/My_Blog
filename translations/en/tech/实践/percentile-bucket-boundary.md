---
slug: percentile-bucket-boundary
title: "Why a histogram put 15 in the bucket ending at 21"
description: "A power-of-four grouping scheme and an integer step made PercentileBuckets skip the upper bound of 16. A regression test checks both ends of every bucket."
coverAlt: "A sample of 15 sits among upper bounds of 14, 16 and 21. The old index selects 21. Capping it at the group boundary selects 16."
revisionNote: "Netflix merged the fix and regression test into the main branch. I’ve added the merge details at the end."
---

A histogram can summarize observations using a fixed set of upper bounds. A latency of 15 milliseconds, for instance, should go in the bucket ending at 16. In Netflix Spectator, `PercentileBuckets` put it in the bucket ending at 21.

The observation was still there. Its index had stepped past the end of a group of buckets. The nearby upper bounds give us a place to start.

```text
..., 12, 13, 14, 16, 21, 26, ...
```

Each interval includes its lower bound and excludes its upper bound. The lookup picks the first upper bound strictly greater than the input, with one exception for the maximum value, which goes in the final bucket. That puts both 14 and 15 in the bucket ending at 16. The bucket ending at 21 starts at 16. The old implementation returned 16 for 14, then moved 15 into the next bucket one step too early.

## How Spectator generates bucket boundaries

Spectator spaces its bucket boundaries farther apart as values grow. Each group starts at a power of 4, and integer division gives the step size `base / 3`. When `base = 4`, the step is 1. The group generates upper bounds through 14, and the next group starts at 16.

```text
base = 4
delta = base / 3 = 1
Upper bounds in this group: 4, 5, 6, ... 13, 14
Next group starts at: 16
```

To map an input to a bucket, the code uses the current power of 4 to locate the group’s starting index in the array. It then computes an offset using that integer step. For 15 the calculation gives us

```text
offset = (15 - 4) / 1 = 11
```

This offset is already outside the range of the group starting at `4`. The old code added it to the group’s starting index and advanced to the next upper bound, overshooting 16 and landing on 21.

## Capping the index

The fix keeps the bucket array intact. Once we have a candidate index, we cap it at the starting index of the next group.

```java
int power = shift / 2;
int candidate = POWER_OF_4_INDEX[power]
    + offset + 1;
int next = POWER_OF_4_INDEX[power + 1];
return Math.min(candidate, next);
```

For the group with `base = 4`, the next group starts at array index 14. The candidate for 15 is index 15. Taking the smaller of the two brings us back to index 14, whose upper bound is 16. The bucket definitions stay the same. The cap only changes which index we choose when we overshoot the group boundary.

The highest group needs a limit too. There’s no higher power of 4 in the table, so initialization appends the index of the last bucket. That lets the highest group use the same cap and keeps `Long.MAX_VALUE` in the final bucket.

## A regression test for every bucket boundary

The existing randomized test checked `v <= bucket(v)`. Mapping 15 to 21 satisfies that assertion. A monotonicity check would pass too, since 14, 15 and 16 map to 16, 21 and 21, a sequence that never decreases. The question we need to ask is whether the input would fit in an earlier bucket.

Testing one input would miss the remainders that integer division leaves in other groups. The new test walks all the upper bounds. For each bucket, it checks that both the lower bound and the last integer before the upper bound map to that bucket.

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

The new test failed on the old code at the boundary of 16. It expected `bucket(15)` to return 16 and got 21. With the fix, all 12 cases in `PercentileBucketsTest` passed. A JUnit scan of the API module reported 1,717 passed, 14 aborted, 1 skipped and no failures. The full Gradle task required JDK 25, which I didn’t have installed, so I didn’t complete a repository-wide Gradle build.

On December 21, 2026, Netflix merged [Spectator #1363](https://github.com/Netflix/spectator/pull/1363) into `main`. The [merge commit](https://github.com/Netflix/spectator/commit/f34bfdcf02b3f98543805bd3a1718b17b8be9523) shows both halves of the change. The production code caps the candidate index. The test checks both ends of every bucket, giving values like 15 a chance to expose the bug.
