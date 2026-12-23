---
id: 6-find-minimum-in-rotated-sorted-array
title: "153. Find Minimum in Rotated Sorted Array"
description: "Compare the middle with the last element to learn which side the wrap is on"
sidebar_position: 6
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Binary Search</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Rotated Array</span>

> **Problem Statement:** A sorted array of distinct numbers has been rotated some number of times, so it climbs, drops once, then climbs again. Return its smallest value in $O(\log n)$ time.

---

### Examples

```text
Input:  nums = [3,4,5,1,2]
Output: 1

Explanation:
  The original 1,2,3,4,5 was rotated three
  places. The single drop is between the 5 and
  the 1, and the value just after it is the
  smallest.
```

```text
Input:  nums = [4,5,6,7,0,1,2]
Output: 0

Explanation:
  Rotated four places. Again the answer sits
  immediately after the one place where the
  array goes down instead of up.
```

```text
Input:  nums = [11,13,15,17]
Output: 11

Explanation:
  Rotated zero places, which the problem allows.
  There is no drop at all, so the smallest value
  is simply the first one.
```

A rotation of zero is a legal input, and it is what the first mistake below gets wrong.

---

### Constraints

```text
1 <= nums.length <= 5000
-5000 <= nums[i] <= 5000
All values are distinct, and nums is a rotation
of a sorted array.
```


### Picture it

A rotated sorted array has exactly one place where it stops climbing:

```text
4, 5, 6, 7, 0, 1, 2
            ^
            the one drop, and the smallest
            value sits just after it
```

Find the drop and you have found the minimum. The array is not sorted overall, but it is made of two sorted runs, and the minimum is the first element of the second run.

So each step has to answer one question: is the drop to the left of the middle, or to the right?

---

### How to think about it

Compare the middle element with the **last** element of the current range.

- **The middle is bigger than the last.** The middle is still up on the first, higher run, and the drop has to be somewhere after it. The minimum lies strictly to the right, so `low` moves past the middle.
- **The middle is not bigger than the last.** The middle is already down on the second, lower run. The minimum is at the middle or before it, so `high` becomes the middle and the middle stays in play.

When the markers meet, they are on the minimum.

**Why compare against the last element and not the first?** Because comparing against the first is ambiguous. In an array that was never effectively rotated, like `[1, 2, 3, 4, 5]`, the middle is bigger than the first element, which looks exactly like the rotated case even though the minimum is at the very start. Comparing against the last element has no such blind spot: in a sorted run the middle is always smaller than the last, which correctly sends the search leftward.

That makes a fully sorted array fall out as an ordinary case rather than needing special handling.

---

### Walking through the example

Take `nums = [4, 5, 6, 7, 0, 1, 2]`, with the range covering positions `0` to `6`.

1. **The middle is position 3, holding `7`.** The last element in range is `2`. Seven is bigger, so the middle is on the high run and the drop is to the right. The range becomes `4` to `6`.
2. **The middle is position 5, holding `1`.** The last is `2`. One is not bigger, so the middle is on the low run. Keep it: the range becomes `4` to `5`.
3. **The middle is position 4, holding `0`.** The last in range is `1`. Not bigger, so the range becomes `4` to `4`.

The markers meet at position `4`, which holds `0`.

---

### The code

```python
class Solution:
    def findMin(self, nums: list[int]) -> int:
        low, high = 0, len(nums) - 1

        while low < high:
            mid = (low + high) // 2

            # bigger than the last value means the drop is still ahead
            if nums[mid] > nums[high]:
                low = mid + 1
            else:
                high = mid

        return nums[low]
```

---

### Common mistakes

**Comparing the midpoint against `nums[low]` instead of `nums[high]`.** The left end tells you nothing useful, because the midpoint is above it both when the array is unrotated and when the drop is still ahead.

Trace `nums = [1, 2, 3]`, which is rotated zero places. The midpoint value `2` is greater than `nums[low]`, which is `1`, so the code concludes the drop is to the right and moves `low` past it, eventually returning `3`. The correct answer is `1`. Across every rotation of `1..n` for `n` up to eight, this gets 24 of 36 wrong. The right end works because `nums[mid] > nums[high]` means the drop is strictly between them, and `nums[mid] < nums[high]` means it is not.

**Writing `high = mid - 1`.** The midpoint may itself be the smallest value, so it has to stay in the range when the comparison says the drop is not ahead.

Trace `nums = [3, 1, 2]`. The midpoint is `1`, holding the value `1`, which is below `nums[high]`, so the drop is not to the right. Setting `high = 0` throws the answer away and the function returns `3`. The correct answer is `1`. Over the same 36 rotations this is wrong 11 times. Use `high = mid`.

**Writing `while low <= high`.** With `high = mid` in one branch, `low <= high` gives the loop a state it can never leave.

Trace `nums = [3, 4, 5, 1, 2]`. The search narrows correctly until `low` and `high` both point at the `1`. The test `low <= high` still passes, the midpoint is that same position, the value is not above itself, so `high = mid` changes nothing and the loop spins: it was still running after 200 steps. This search narrows to one survivor, so it ends the moment `low` and `high` meet.

---

### Time and space complexity

#### Time: $O(\log n)$

One comparison discards half the range every step.

#### Space: $O(1)$

Two markers and a midpoint.

---

### Remember this

A rotated sorted array drops exactly once, and the minimum sits right after the drop. Compare the middle against the **last** element of the range: bigger means the drop is to the right, otherwise the minimum is at the middle or left of it. Comparing against the first element instead cannot tell a rotated array from an unrotated one. $O(\log n)$ time, $O(1)$ space.
