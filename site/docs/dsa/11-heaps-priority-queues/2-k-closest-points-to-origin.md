---
id: 2-k-closest-points-to-origin
title: "973. K Closest Points to Origin"
description: "Hold the k best so far and evict the worst, with no square roots involved"
sidebar_position: 2
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Heaps & Priority Queues</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Max-Heap</span>

> **Problem Statement:** Given a list of points on a plane and a number `k`, return the `k` points nearest the origin, in any order.

---

### Examples

```text
Input:  points = [[1,3],[-2,2]], k = 1
Output: [[-2,2]]

Explanation:
  Squared distances are 10 and 8, so [-2,2] is
  the nearer of the two.
```

```text
Input:
  points = [[3,3],[5,-1],[-2,4]]
  k = 2
Output: [[3,3],[-2,4]]

Explanation:
  Squared distances are 18, 26 and 20. The two
  smallest are 18 and 20. Any order is accepted.
```

```text
Input:  points = [[0,1],[1,0]], k = 2
Output: [[0,1],[1,0]]

Explanation:
  A tie at distance 1, and k covers both, so
  both come back.
```

Comparing squared distances gives the same ordering as comparing real distances, so the square root is never needed.

---

### Constraints

```text
1 <= k <= points.length <= 10^4
-10^4 <= x, y <= 10^4
```


### Picture it

Imagine keeping a shortlist of the `k` closest points found so far. Each new point gets compared against the **worst** entry on that shortlist. If the newcomer is closer, it takes that entry's place; if not, it is discarded.

For that to be quick, the shortlist has to answer one question instantly: which of my entries is furthest away? That is a heap, arranged so the largest distance sits on top.

The shortlist never grows beyond `k`, which is what keeps the work small. Sorting all the points would arrange millions of them to answer a question about ten.

---

### How to think about it

Walk the points, pushing each onto the heap along with its distance. Whenever the heap holds more than `k`, pop the top, which is the furthest, discarding it. At the end the heap holds exactly the `k` closest.

Two practical points.

**Do not compute square roots.** Distance from the origin is the square root of `x² + y²`, but the square root is a strictly increasing function, so comparing `x² + y²` directly orders the points identically. Skipping it avoids floating-point work and any rounding worries, and it is a good thing to say out loud.

**Python's heap is a min-heap**, which puts the *smallest* on top, the opposite of what is needed here. Push the **negated** distance so the furthest point sits on top and gets evicted. This negation trick is the standard way to get a max-heap in Python.

A sorted order is not required by the problem, so the heap's contents can be returned as they are.

**The alternative** is quickselect, which partitions the points around a pivot until the `k` closest are at the front. That is $O(n)$ on average rather than $O(n \log k)$, and it is the better answer when `k` is close to `n`. It is also longer to write and has a bad worst case, so the heap is the sensible default.

---

### Walking through the example

Take `points = [[1, 3], [-2, 2]]` with `k = 1`.

1. **Point `[1, 3]`.** Its squared distance is `1 + 9 = 10`. Push it. The heap holds one entry, which is not more than `k`, so nothing is evicted.
2. **Point `[-2, 2]`.** Its squared distance is `4 + 4 = 8`. Push it, so the heap now holds two entries, which is more than `k`.
3. **Evict the furthest.** The top of the max-heap is `[1, 3]` at distance `10`, so it goes.

The heap holds `[-2, 2]`, which is the answer. Note that no square root was ever taken: comparing `8` against `10` settles it.

---

### The code

```python
import heapq

class Solution:
    def kClosest(self, points: list[list[int]], k: int) -> list[list[int]]:
        heap = []

        for x, y in points:
            # no square root: squaring preserves the ordering
            distance = x * x + y * y

            # negated, because Python's heap keeps the smallest on top
            heapq.heappush(heap, (-distance, x, y))

            if len(heap) > k:
                heapq.heappop(heap)   # drop the furthest

        return [[x, y] for _, x, y in heap]
```

---

### Common mistakes

**Not negating the distance.** Python's heap keeps the *smallest* value on top, so a plain push makes the pops discard the nearest points rather than the furthest.

Trace `points = [[1,3],[-2,2],[2,-2],[5,8],[0,1]]`, `k = 2`, whose squared distances are 10, 8, 8, 89 and 1. Pushing the distance unnegated returns `[[1,3],[5,8]]`, distances 10 and 89. The correct answer is `[[0,1],[2,-2]]`, distances 1 and 8. Negating turns the min-heap into a max-heap, so the value popped is the worst candidate held.

**Checking the size before the push instead of after.** The heap has to be allowed to go one over and then trimmed.

Trace the same five points with `k = 2`. Popping before pushing means the size test sees `k` at most, never more, and the heap ends up holding three points: `[[-2,2],[0,1],[2,-2]]`. The correct answer has exactly two. Push first, then pop if the size now exceeds `k`.

**Reading the wrong slots when unpacking.** The tuples hold the negated distance first, so the coordinates are the second and third entries.

Trace the same five points with `k = 2`. Writing `[[d, x] for d, x, y in heap]` returns `[[-8,2],[-1,0]]`, a list of negated distances paired with x coordinates. The correct answer is `[[0,1],[2,-2]]`. The values look like coordinates, and the negative signs are the only hint that something is wrong.

---

### Time and space complexity

#### Time: $O(n \log k)$

Every point is pushed once, and each push or pop costs about $\log k$ because the heap never holds more than `k` entries.

Sorting everything would be $O(n \log n)$. With a million points and `k` of ten, the difference is roughly three operations per point instead of twenty.

#### Space: $O(k)$

The heap. This matters as much as the speed when the points arrive as a stream too large to hold.

---

### Remember this

Keep a shortlist of size `k` and evict its worst entry whenever it overflows, which needs the furthest point on top, so negate the distance to turn Python's min-heap into a max-heap. Compare squared distances and never take a square root, since squaring preserves the order. $O(n \log k)$ time, $O(k)$ space.
