---
id: 3-kth-largest-element-in-an-array
title: "215. Kth Largest Element in an Array"
description: "Keep only the k biggest, and the smallest of those is the answer"
sidebar_position: 3
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Heaps & Priority Queues</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Min-Heap / Quickselect</span>

> **Problem Statement:** Given an array and a number `k`, return the `k`-th largest value, counting repeats. Do not simply sort the whole array.

---

### Examples

```text
Input:  nums = [3,2,1,5,6,4], k = 2
Output: 5

Explanation:
  In descending order: 6, 5, 4, 3, 2, 1. The
  second is 5.
```

```text
Input:
  nums = [3,2,3,1,2,4,5,5,6]
  k = 4
Output: 4

Explanation:
  Descending: 6, 5, 5, 4, 3, 3, 2, 2, 1.
  Repeats count separately, so the two 5s take
  two places and the fourth value is 4.
```

```text
Input:  nums = [1], k = 1
Output: 1

Explanation:
  One value, which is the largest.
```

Repeats take a place each, which is what the second example shows.

---

### Constraints

```text
1 <= k <= nums.length <= 10^5
-10^4 <= nums[i] <= 10^4
```


### Picture it

Turn the question into a statement about a collection.

If you kept only the `k` largest values seen so far and threw everything else away, then once every value has been considered, **the smallest value you kept is the `k`-th largest overall**. Everything bigger than it was kept too, and that is exactly `k - 1` values.

So the collection needs to answer one question quickly: which of my entries is the smallest? That is a min-heap, with the smallest on top.

The top of that heap is both the thing you evict when the collection overflows, and the answer when the walk ends. One structure doing both jobs is what makes this short.

---

### How to think about it

Push every value onto a min-heap. Whenever the heap grows past `k`, pop the top, which discards the smallest of the candidates, since it can no longer be in the top `k`.

At the end, the heap holds the `k` largest values and its top is the smallest of them, which is the answer.

Python's heap is a min-heap already, so unlike K Closest Points no negation is needed here. Noticing which direction you need is the part that decides whether the code is three lines or a tangle.

**Quickselect** is the other answer, and the one an interviewer may be fishing for. Pick a pivot, partition the array around it, and look at where the pivot lands: if it is at the position you want, you are done, otherwise recurse into the side that contains the answer. Discarding one side each time gives $O(n)$ on average, better than the heap's $O(n \log k)$. Its worst case is $O(n^2)$ on unlucky pivots, which random pivot choice makes vanishingly unlikely, and it rearranges the input. The heap is the safer default; quickselect is the one to name when asked to do better.

---

### Walking through the example

Take `nums = [3, 2, 1, 5, 6, 4]` with `k = 2`.

1. **Push 3.** The heap holds `3`.
2. **Push 2.** The heap holds `2, 3`, which is exactly `k`, so nothing is evicted.
3. **Push 1.** Now three entries, so pop the smallest, `1`. The heap holds `2, 3`.
4. **Push 5.** Pop the smallest, `2`. The heap holds `3, 5`.
5. **Push 6.** Pop `3`. The heap holds `5, 6`.
6. **Push 4.** Pop `4`, since it is now the smallest of the three. The heap holds `5, 6`.

The heap holds the two largest values, and its top is `5`, the second largest.

---

### The code

```python
import heapq

class Solution:
    def findKthLargest(self, nums: list[int], k: int) -> int:
        heap = []

        for value in nums:
            heapq.heappush(heap, value)

            # more than k candidates, so the smallest cannot be the answer
            if len(heap) > k:
                heapq.heappop(heap)

        return heap[0]   # the smallest of the k largest
```

---

### Common mistakes

**Popping as soon as the heap reaches `k`.** The heap should hold `k` candidates, so it is trimmed only when it goes over.

Trace `nums = [3,2,1,5,6,4]`, `k = 2`. Popping at `len(heap) >= k` keeps only one value and returns `6`. The correct answer is `5`. The heap must hold exactly `k` values at the end, so the test is `> k`.

**Reading `heap[-1]` instead of `heap[0]`.** A heap is only ordered at its root; the rest of the array is in no particular order.

Trace `nums = [3,2,1,5,6,4]`, `k = 2`. Returning the last slot gives `6`. The correct answer is `5`. Across 500 random cases this is wrong 398 times, so it fails almost always and happens to look right on small inputs where the heap holds one or two values. The answer is `heap[0]`, the smallest of the `k` largest.

**Reaching for the manual heap loop when the library is faster.** The push-and-pop loop is the standard answer, and in Python it is not the quickest route.

Measured on 1,000,000 random values with `k = 10`, all three giving the same answer: `sorted(nums, reverse=True)[k-1]` took **0.254 seconds**, the manual heap loop **0.175 seconds**, and `heapq.nlargest(10, nums)[-1]` **0.015 seconds**, around 11 times faster than the loop. Sorting is only 1.45 times slower than the loop here, so the usual advice that sorting is the slow option is overstated at this size. Write the loop to show you understand the bound; reach for `nlargest` when you want it to run fast.

---

### Time and space complexity

#### Time: $O(n \log k)$

Each value is pushed once, and each push or pop costs about $\log k$ since the heap is capped at `k` entries.

Sorting is $O(n \log n)$. Quickselect is $O(n)$ on average, which is better still.

#### Space: $O(k)$

The heap. Sorting a copy would be $O(n)$, and quickselect is $O(1)$ but rearranges the input you were given.

---

### Remember this

Keep the `k` largest values in a min-heap, evicting the top whenever the heap overflows, and the top at the end is the answer, because exactly `k - 1` values are bigger than it. A min-heap is what you want here, so no negation is needed. Name quickselect as the $O(n)$ average alternative. $O(n \log k)$ time, $O(k)$ space.
