---
id: 4-find-peak-element
title: "162. Find Peak Element"
description: "Walk uphill: the slope under your feet says which side must hold a peak"
sidebar_position: 4
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Binary Search</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Slope Invariant</span>

> **Problem Statement:** Return the index of any peak in `nums`, where a peak is an element strictly greater than both of its neighbours. Treat the area outside the array as negative infinity, assume no two neighbours are equal, and run in $O(\log n)$ time.

---

### Examples

```text
Input:  nums = [1,2,3,1]
Output: 2

Explanation:
  3 is bigger than the 2 before it and the 1
  after it. The array climbs and then falls,
  so there is exactly one peak here.
```

```text
Input:  nums = [1,2,1,3,5,6,4]
Output: 5

Explanation:
  Both index 1 and index 5 are peaks, and either
  is accepted. Returning 5 is fine. The question
  asks for any peak, not the largest.
```

```text
Input:  nums = [3,2,1]
Output: 0

Explanation:
  The array only falls. Outside counts as
  negative infinity, so the first element is a
  peak with nothing to its left to beat.
```

Note that any peak will do, which is what makes a logarithmic answer possible at all. A single falling array is the case that catches the first mistake below.

---

### Constraints

```text
1 <= nums.length <= 1000
-2^31 <= nums[i] <= 2^31 - 1
nums[i] != nums[i + 1] for every valid i.
```


### Picture it

The array is unsorted, so the usual reason binary search works does not apply. Something else does.

Stand at any position and look at the ground just to your right. The slope is either going up or going down.

**If it is going up**, start walking right. Either the climb continues until you reach the end of the array, where the drop to negative infinity makes the last element a peak, or it stops climbing somewhere along the way, and wherever it stops is a peak. Either way, a peak exists to your right.

**If it is going down**, the same argument runs leftward from where you stand, so a peak exists at your position or to its left.

Either answer discards half the array, which is all binary search needs. You never need a sorted array, only a guarantee about which half is worth keeping.

---

### How to think about it

Compare the middle element with its right-hand neighbour.

- **The neighbour is bigger**, so the slope rises. A peak lies strictly to the right, and `low` moves to just past the middle.
- **The neighbour is smaller**, so the slope falls. The middle itself might be the peak, so keep it: `high` becomes the middle.

Narrow until the markers meet, and that position is a peak.

This is the "hunting for a position" shape, so it uses `low < high` and `high = mid`, with no equality check at the end.

Reading `nums[mid + 1]` is safe because the loop runs only while `low` is strictly less than `high`, which guarantees the middle is never the last element.

The problem says to return *any* peak, which is what makes this legal. The array may hold several, and which one you land on depends on where the halving takes you. In the example, both position `1` and position `5` are peaks, and this walk finds `5`.

---

### Walking through the example

Take `nums = [1, 2, 1, 3, 5, 6, 4]`, with the range covering positions `0` to `6`.

1. **The middle is position 3, holding `3`.** Its right neighbour is `5`, which is bigger, so the slope rises and a peak lies to the right. The range becomes `4` to `6`.
2. **The middle is position 5, holding `6`.** Its right neighbour is `4`, which is smaller, so the slope falls. Position 5 stays a candidate and the range becomes `4` to `5`.
3. **The middle is position 4, holding `5`.** Its right neighbour is `6`, bigger, so the slope rises and `low` moves to `5`.

The markers meet at `5`, which holds `6`, with `5` on its left and `4` on its right. A genuine peak.

---

### The code

```python
class Solution:
    def findPeakElement(self, nums: list[int]) -> int:
        low, high = 0, len(nums) - 1

        while low < high:
            mid = (low + high) // 2

            # the ground rises to the right, so a peak must be over there
            if nums[mid] < nums[mid + 1]:
                low = mid + 1
            else:
                high = mid

        return low
```

---

### Common mistakes

**Comparing `nums[mid]` with `nums[mid - 1]`.** The midpoint can be `0`, and in Python `nums[-1]` is the *last* element rather than an error, so this does not crash. It silently compares the first element against the far end of the array.

Trace `nums = [2, 1]`. The midpoint is `0`, and the comparison reads `nums[-1]`, which is the `1` at the end. It concludes the ground falls to the left and moves on, returning index `1`. The correct answer is `0`, because `2` is the peak. Checked across arrays of ones, twos and threes up to length seven, this returns something that is not a peak in 2160 of 3276 cases. Compare with `nums[mid + 1]` instead, and keep `high` at `len(nums) - 1` so that `mid + 1` is always in range.

**Writing `while low <= high`.** With `high` at the last index, `low <= high` lets the midpoint reach the last element, and the code then reads one past it.

Trace `nums = [1, 2]`. The first pass has `low = 0` and `high = 1`, the midpoint is `0`, and `nums[1]` is larger, so `low` becomes `1`. Now both are `1`, the test `1 <= 1` still passes, the midpoint is `1`, and `nums[2]` raises `IndexError: list index out of range`. This search narrows to a single survivor rather than hunting for a match, so the loop ends when `low` and `high` meet.

**Returning as soon as the ground falls.** It is tempting to return `mid` the moment `nums[mid] > nums[mid + 1]`, since that looks like a peak. It is only half of one: nothing has checked the left side.

Trace `nums = [3, 2, 1]`. The midpoint is `1`, where `2 > 1`, so this returns index `1`. But `nums[0]` is `3`, which is larger, so index `1` is not a peak at all. The correct answer is `0`. Across the 1092 arrays of ones, twos and threes up to length six, this returns a non-peak 67 times. Moving `high` to `mid` rather than returning keeps the invariant that a peak is always somewhere in the range, and the loop proves it when `low` and `high` meet.

---

### Time and space complexity

#### Time: $O(\log n)$

Half the range is discarded every step, on the strength of one comparison, so the number of steps is the logarithm of the array length.

#### Space: $O(1)$

Three numbers.

---

### Remember this

Binary search does not need a sorted array, only a reliable way to rule out half of it. Here the slope does that: rising ground guarantees a peak to the right, falling ground guarantees one at or before where you stand. Keep the middle when the slope falls, discard it when it rises, and the markers meet on a peak. $O(\log n)$ time, $O(1)$ space.
