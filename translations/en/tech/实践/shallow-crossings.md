---
slug: shallow-crossings
title: "How a 1.15° angle hid all four intersections"
description: "An AntV polygon test reveals the angle cutoff hidden in a tolerance of 0.001. Four crossings and a pair of parallel segments put the fix to the test."
coverAlt: "A horizontal rectangle and a tilted parallelogram have four points of intersection along their edges. The vertical scale is exaggerated."
---

Lay a ruler horizontally on a table. Turn a second ruler just slightly and place it across the first. The ends of both rulers can stick out while their middles overlap.

I ran into this exact situation in AntV’s `isPolygonsIntersect`. The original function returned `false` for the two quadrilaterals below in either argument order. What surprised me most was that multiplying every coordinate by 100 made no difference.

## Find the four intersections by hand

The teal shape is rectangle A. The orange one is parallelogram B. The illustration stretches the vertical scale by a factor of about 8 to make the crossings visible. All the angles below use the original coordinates.

![Four boundary crossings between the quadrilaterals and the results before and after the change for the same inputs](/My_Blog/art/engineering/antvis-util-141.en.svg)

```js
const A = [[-150, -1], [150, -1], [150, 1], [-150, 1]]
const B = [[-150, -4], [150, 2], [150, 4], [-150, -2]]
```

The long edges of A lie on `y = -1` and `y = 1`. Both long edges of B have slope `6 / 300`. Their lines are `y = x / 50 - 1` and `y = x / 50 + 1`. Substitute the two heights of A to get the four points.

| Edge of A | Meets B’s lower edge at | Meets B’s upper edge at |
| --- | --- | --- |
| Lower | (0, -1) | (-100, -1) |
| Upper | (100, 1) | (0, 1) |

All four x-coordinates lie between -150 and 150, so the crossings fall on the finite segments themselves. We now have an independent way to check the program’s answer.

## What does 0.001 control?

The [original implementation](https://github.com/antvis/util/blob/12b7cc689ede2de688a2e8a5910b8665aa62c36a/src/math/is-polygons-intersect.ts) first checks whether the bounding rectangles overlap, then looks for a vertex of either shape inside the other. These inputs pass the first check, but all eight vertices lie outside the opposite shape. The answer therefore depends on the final step, which tests pairs of segments.

Take the two lower edges. Their direction vectors are `u = (300, 0)` and `v = (300, 6)`. Before computing the intersection, the code checks this condition.

```ts
if (sqrKross > tolerance * sqrLen0 * sqrLen1) {
  // Only then compute the position of the intersection on each segment.
}
```

On the left is the square of the cross product. On the right is the product of the two squared lengths multiplied by `0.001`. For two segments of positive length, divide both sides by the product of the squared lengths. What remains on the left is the squared sine of the angle between them.

```text
sin²θ = 1800² / (90000 × 90036)
      = 1 / 2501
      ≈ 0.00039984
```

That value is below 0.001. Reversing either edge changes the sign of the cross product, but squaring removes that difference. All four pairs of long edges fail the same check. In terms of angles, the code skips the calculation whenever the acute angle is at most about **1.81°**. The angle here is only about **1.15°**.

That explains why scaling the coordinates didn’t help. Multiply the lengths by 100 and both the numerator and denominator grow by a factor of 100 million. The ratio stays the same. Even if we reduced the threshold tenfold, we could construct a new pair of longer, more nearly parallel shapes that still cross.

## Check where the intersection falls

Let the segments start at p and q, with direction vectors u and v. If their lines have a unique intersection, then `p + s·u = q + t·v`. Taking the cross product of both sides with v or u eliminates one unknown at a time. We then check whether both s and t lie in the closed interval [0, 1].

Paste this into a browser console. In the last example, the second segment has shifted upward. The extended lines still meet, but the intersection now lies outside the segments.

```js
function crossing(p, endP, q, endQ) {
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]]
  const cross = (a, b) => a[0] * b[1] - a[1] * b[0]
  const u = sub(endP, p)
  const v = sub(endQ, q)
  const e = sub(q, p)
  const k = cross(u, v)
  if (k === 0) return null

  const s = cross(e, v) / k
  const t = cross(e, u) / k
  if (s < 0 || s > 1 || t < 0 || t > 1) return null
  return [p[0] + s * u[0], p[1] + s * u[1]]
}

console.log(crossing([-150, -1], [150, -1], [-150, -4], [150, 2])) // [0, -1]
console.log(crossing([0, 0], [300, 6], [0, 1], [300, 7]))          // null
console.log(crossing([-150, -1], [150, -1], [-150, 0], [150, 6])) // null
```

In the first example, s and t both equal 0.5. The crossing is the midpoint of each segment, comfortably far from either endpoint. The old check excluded it before endpoint rounding could even enter the picture.

## Why include two parallel segments?

One incorrect implementation could pass a test that only expects `true`. It could return true whenever the bounding rectangles overlap. That’s why the second example deliberately uses two segments with the same slope, one unit apart vertically. Their bounding rectangles overlap by 5 units on the vertical axis, yet the segments stay apart.

I ran the same inputs through both versions of the polygon function, then swapped the argument order.

| Input | Original `12b7cc6` | Modified `d0fafe4` |
| --- | --- | --- |
| A, B | false | true |
| B, A | false | true |
| Parallel segments, both orders | false | false |

[The patch I submitted to AntV](https://github.com/antvis/util/pull/141/files) preserves the existing parameter range checks and skips this division only when the cross product is zero. In the example, `null` means this step found no unique crossing on the segments. Collinear overlap, segments that degenerate to points and floating-point cancellation at very large coordinates each need separate handling under the geometry rules of the application.

Next time I see a tolerance in geometry code, I’ll start by writing down the units on both sides. In this case, cancelling a common factor was enough to reveal the angle cutoff hidden in that decimal.
