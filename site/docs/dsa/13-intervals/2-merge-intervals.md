---
id: 2-merge-intervals
title: "56. Merge Intervals"
description: "Sorted by start, each interval either extends the last one or begins a new one"
sidebar_position: 2
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Intervals</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Sorting by Start Time</span>

> **Problem Statement:** Given a list of intervals, combine every group that overlaps and return the resulting non-overlapping list.

---

### Examples

```text
Input:
  intervals = [[1,3],[2,6],[8,10],[15,18]]
Output: [[1,6],[8,10],[15,18]]

Explanation:
  [1,3] and [2,6] overlap and become [1,6]. The
  other two touch nothing.
```

```text
Input:  intervals = [[1,4],[4,5]]
Output: [[1,5]]

Explanation:
  Touching at a single point counts as
  overlapping here, so these merge.
```

```text
Input:  intervals = [[1,4],[2,3]]
Output: [[1,4]]

Explanation:
  The second sits entirely inside the first, so
  the merged end must stay at 4, not drop to 3.
```

The last two examples each pin down one line of the solution: the comparison and the `max`.

---

### Constraints

```text
1 <= intervals.length <= 10^4
intervals[i].length == 2
0 <= start <= end <= 10^4
```


### Picture it

Sort by start time, then walk the intervals in order keeping one **open** interval in hand.

Each new interval is one of two things:

- **It overlaps the open one**, meaning it starts at or before the open one's end. Absorb it by stretching the open interval's end if the newcomer reaches further.
- **It does not overlap**, meaning it starts after the open interval ends. Nothing later can reach back to touch the open one either, so file it away as final and let the newcomer become the open interval.

That is the whole algorithm, and it works because sorting guarantees starts only ever move forward.

---

### How to think about it

The comparison is "does the new interval start at or before the open interval's end".

Note the **at or before**. Unlike Meeting Rooms, touching intervals should merge here: `[1, 3]` and `[3, 5]` cover the continuous stretch from `1` to `5`, so they become `[1, 5]`. The two problems use opposite strictness for the same comparison, which is exactly the kind of thing to pause on.

When absorbing, stretch the end to the **larger** of the two ends. Taking the newcomer's end blindly is wrong, because a short interval can sit entirely inside a long one: merging `[1, 10]` with `[2, 3]` must still end at `10`.

Why filing an interval away is safe: everything still to come starts at or after the current newcomer's start, which is already past the open interval's end. So nothing later can touch it, and it is final.

Building the answer by appending and then modifying its last entry keeps the code to one pass with no separate "open interval" variable to flush at the end.

---

### Walking through the example

Sorting gives `[[1, 3], [2, 6], [8, 10], [15, 18]]`.

1. **`[1, 3]`** is the first, so it becomes the open interval.
2. **`[2, 6]`** starts at `2`, which is before `3`, so they overlap. Stretch the end to the larger of `3` and `6`, giving `[1, 6]`.
3. **`[8, 10]`** starts at `8`, after `6`, so there is no overlap. File `[1, 6]` as final and open `[8, 10]`.
4. **`[15, 18]`** starts after `10`, so file `[8, 10]` and open `[15, 18]`.

At the end `[15, 18]` is already in the answer, because each interval is appended when it opens rather than when it closes.

The result is `[[1, 6], [8, 10], [15, 18]]`.

---

### The code

```python
class Solution:
    def merge(self, intervals: list[list[int]]) -> list[list[int]]:
        intervals.sort(key=lambda span: span[0])
        out = []

        for start, end in intervals:
            # touching counts as overlapping here, so the test is "at or before"
            if out and start <= out[-1][1]:
                # stretch, but never shrink: a short interval may sit inside
                out[-1][1] = max(out[-1][1], end)
            else:
                out.append([start, end])

        return out
```

---

### Common mistakes

**Using `<` so that touching intervals stay apart.** Here two intervals that meet at a point are treated as overlapping.

Trace `intervals = [[1,4],[4,5]]`. With `start < out[-1][1]` the test is `4 < 4`, which fails, so the result is `[[1,4],[4,5]]`. The correct answer is `[[1,5]]`. Note that this is the opposite convention from the meeting-rooms problem, where touching is explicitly allowed; the problem statement decides it each time.

**Overwriting the end instead of taking the maximum.** A short interval can sit entirely inside the one already collected.

Trace `intervals = [[1,4],[2,3]]`. Writing `out[-1][1] = end` sets the end back to `3`, giving `[[1,3]]`. The correct answer is `[[1,4]]`. The merged interval can only ever grow, so the assignment is `max(out[-1][1], end)`.

**Not sorting first.** Without the sort an interval can be dropped altogether, not merely left unmerged.

Trace `intervals = [[1,4],[0,4]]`. The second starts at `0`, which is not at or before the collected end in the way the check expects, so it is absorbed and the result is `[[1,4]]`. The correct answer is `[[0,4]]`: the start at `0` is lost. On `[[1,4],[7,11],[0,4],[6,10]]` the output is `[[1,4],[7,11]]` against a correct `[[0,4],[6,11]]`. Sorting by start time is what lets a single pass look only at the last interval collected.

---

### Time and space complexity

#### Time: $O(n \log n)$

The sort dominates. The merge itself is one pass, doing a comparison and at most one append per interval.

#### Space: $O(n)$

The output list, which in the worst case holds every interval because none of them overlap. Beyond that, nothing grows.

---

### Remember this

Sort by start, then each interval either extends the last one in the answer or starts a new one. Use "at or before" so touching intervals merge, which is the opposite strictness to Meeting Rooms. When extending, take the larger end, or a long interval swallowing a short one comes out truncated. $O(n \log n)$ time.
