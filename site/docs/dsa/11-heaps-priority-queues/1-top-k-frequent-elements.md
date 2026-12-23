---
id: 1-top-k-frequent-elements
title: "347. Top K Frequent Elements"
description: "Counts are bounded by the array length, so use them as bucket numbers"
sidebar_position: 1
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Heaps & Priority Queues</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Bucket Sort / Min-Heap</span>

> **Problem Statement:** Given an array and a number `k`, return the `k` values that appear most often, in any order.

---

### Examples

```text
Input:  nums = [1,1,1,2,2,3], k = 2
Output: [1,2]

Explanation:
  1 appears three times and 2 appears twice, so
  those are the two most frequent. The 3 appears
  once and misses out.
```

```text
Input:  nums = [1], k = 1
Output: [1]

Explanation:
  One value, asked for once.
```

```text
Input:  nums = [7,7], k = 1
Output: [7]

Explanation:
  A value can appear as many times as the array
  is long, which decides how big the counting
  table has to be.
```

That last case is the one that sizes the bucket list, and getting it wrong is the first mistake below.

---

### Constraints

```text
1 <= nums.length <= 10^5
-10^4 <= nums[i] <= 10^4
k is in the range [1, the number of distinct
values in nums].
The answer is guaranteed to be unique.
```


### Picture it

Counting is the easy half: one pass with a dictionary gives every value's frequency.

The second half is picking the `k` largest counts, and sorting them is more than the question needs. Sorting arranges **everything**, when all you want is the top few.

The observation that beats sorting is about the counts themselves. In an array of `n` values, no count can exceed `n`. So the possible counts form a small, known range, and anything with a known small range can be bucketed rather than sorted.

Make a row of buckets numbered `0` to `n`, and drop each value into the bucket matching its count. Then read the buckets from the high end down, collecting values until you have `k`.

```text
counts: 1 appears 3 times, 2 appears twice, 3 once

bucket 3: [1]
bucket 2: [2]
bucket 1: [3]
```

---

### How to think about it

Three passes, each linear.

1. **Count** every value with a dictionary.
2. **Bucket** by count, where bucket `i` holds every value seen exactly `i` times. A bucket must be a list, since several values can share a count.
3. **Read down** from the highest bucket, adding values until `k` of them are collected.

No comparison sorting is involved anywhere, which is how this gets to $O(n)$, below the $O(n \log n)$ a sort would cost.

**The heap alternative** fits the block's name and is worth knowing. Keep a min-heap of size `k` holding the best candidates seen so far, pushing each value with its count and popping the smallest whenever the heap grows past `k`. That is $O(n \log k)$, slightly worse in theory, and it is the right answer when the data arrives as a stream and you cannot build a bucket row ahead of time.

---

### Walking through the example

Take `nums = [1, 1, 1, 2, 2, 3]` with `k = 2`.

1. **Count.** The value `1` appears three times, `2` appears twice, `3` once.
2. **Bucket.** Bucket `3` holds `[1]`. Bucket `2` holds `[2]`. Bucket `1` holds `[3]`. The rest are empty.
3. **Read down.** Start at bucket `6`, which is empty, and keep descending. Bucket `3` yields `1`, so one value is collected. Bucket `2` yields `2`, giving two, which is `k`, so stop.

The answer is `[1, 2]`, and buckets below `2` are never examined.

---

### The code

```python
from collections import Counter

class Solution:
    def topKFrequent(self, nums: list[int], k: int) -> list[int]:
        counts = Counter(nums)

        # no value can appear more than len(nums) times, so the range is known
        buckets = [[] for _ in range(len(nums) + 1)]
        for value, count in counts.items():
            buckets[count].append(value)

        out = []
        for count in range(len(nums), 0, -1):
            for value in buckets[count]:
                out.append(value)
                if len(out) == k:
                    return out

        return out
```

---

### Common mistakes

**Sizing the bucket list at `len(nums)`.** A value can appear as many times as the array is long, so that count needs a slot of its own.

Trace `nums = [1, 1]`, `k = 1`. The value `1` has a count of `2`, and `buckets` has only indices `0` and `1`, so `buckets[2].append(1)` raises `IndexError: list index out of range`. The list needs `len(nums) + 1` entries, indices `0` through `len(nums)`.

**Reading the buckets from the low end.** Index `0` holds the counts nothing reached, and the frequent values sit at the far end.

Trace `nums = [1, 1, 1, 2, 2, 3]`, `k = 2`. Walking upward from count `1` returns `[3, 2]`. The correct answer is `[1, 2]`. The loop runs from `len(nums)` down to `1`, which is what makes the first `k` values collected the most frequent ones.

**Assuming the bucket sort is faster than the obvious alternative.** It is the one with the better guarantee, and in Python it is not the quicker of the two.

Measured over 400,000 random values with `k = 20`, both giving the same answer: `Counter(nums).most_common(20)` took **0.087 seconds** against **0.182 seconds** for the bucket version, so the short line is about twice as fast. `most_common` with a `k` does not sort everything either; it keeps a heap of size `k`, in C. The bucket sort is worth knowing because it is $O(n)$ whatever the data, not because it wins a stopwatch, and that is the honest reason to reach for it.

---

### Time and space complexity

#### Time: $O(n)$

Counting is one pass. Filling the buckets is one pass over the distinct values, which is at most `n`. Reading down visits each bucket once and stops as soon as `k` values are collected.

Sorting the counts would be $O(n \log n)$, and the heap version $O(n \log k)$. Bucketing wins because the counts are small integers in a known range, which lets them act as indices rather than things to compare.

#### Space: $O(n)$

The count dictionary plus the bucket row, which has `n + 1` entries.

---

### Remember this

Count first, then notice that no count can exceed the array length, so the counts can be used directly as bucket indices and never sorted. Read the buckets from the top until `k` values are collected. $O(n)$ time and space. Use the size-`k` min-heap instead when the data is a stream, at $O(n \log k)$.
