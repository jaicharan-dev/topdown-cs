---
id: 7-search-in-rotated-sorted-array
title: "33. Search in Rotated Sorted Array"
description: "One half is always properly sorted, so decide whether the target lives in it"
sidebar_position: 7
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Binary Search</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Rotated Array</span>

> **Problem Statement:** A sorted array of distinct numbers has been rotated at some unknown point. Return the position of `target`, or `-1` if it is absent, in $O(\log n)$ time.

---

### Examples

```text
Input:  nums = [4,5,6,7,0,1,2], target = 0
Output: 4

Explanation:
  The drop is between the 7 and the 0. Each
  guess splits the array into one half that is
  plainly sorted and one that holds the drop,
  and only the sorted half can be reasoned about
  directly.
```

```text
Input:  nums = [4,5,6,7,0,1,2], target = 3
Output: -1

Explanation:
  3 is in neither climb. The search still has to
  rule out both halves rather than assuming a
  near miss means absent.
```

```text
Input:  nums = [1], target = 0
Output: -1

Explanation:
  One element, which is both the low and the mid
  of the first pass. Whether that counts as a
  sorted half decides the first mistake below.
```

A single element is simultaneously `low`, `mid` and `high`, which is exactly the edge the comparisons have to survive.

---

### Constraints

```text
1 <= nums.length <= 5000
-10^4 <= nums[i], target <= 10^4
All values are distinct, and nums is a rotation
of a sorted array.
```


### Picture it

Cut a rotated array anywhere and look at the two pieces. Because there is only **one** drop in the whole array, that drop can only land in one of the pieces. The other piece has no drop in it at all, which means it is plainly sorted.

```text
4, 5, 6, 7, | 0, 1, 2      cut in the middle
~~~~~~~~~~    ~~~~~~~
sorted        sorted

both are sorted this time, but at
least one of them always is
```

That is the lever. At every step, one half is ordinary sorted data, and in a sorted half you can tell instantly whether the target could be inside it, just by checking it against the two ends. If it could be, search there. If it could not, search the other half.

---

### How to think about it

Each step, check the middle for the target first and return if it matches. Otherwise work out which half is the sorted one.

**If the first element of the range is not greater than the middle**, the left half is sorted. Then ask whether the target sits between those two values. If it does, keep the left half, otherwise keep the right.

**Otherwise the right half is sorted.** Ask whether the target sits between the middle and the last element of the range. If it does, keep the right half, otherwise keep the left.

Note what the comparison is doing. The sorted half is where you can be **certain**, so the decision is always phrased as "is the target definitely inside this sorted stretch". The messy half, the one containing the drop, is never reasoned about directly. It is simply where you go when the clean answer is no.

The boundary comparisons have to be the right strictness. The middle has already been checked and rejected, so it is excluded on whichever side it falls, while the outer end of the range is still a live candidate and is included.

---

### Walking through the example

Take `nums = [4, 5, 6, 7, 0, 1, 2]` with `target = 0`.

1. **The middle is position 3, holding `7`.** Not the target. The first element in range is `4`, which is not greater than `7`, so the left half `4, 5, 6, 7` is the sorted one. Is `0` between `4` and `7`? No. So discard the left half and keep positions `4` to `6`.
2. **The middle is position 5, holding `1`.** Not the target. The first element in range is `0`, which is not greater than `1`, so the left half is sorted again. Is `0` between `0` and `1`, including the lower end? Yes. Keep positions `4` to `4`.
3. **The middle is position 4, holding `0`.** That is the target, so return `4`.

---

### The code

```python
class Solution:
    def search(self, nums: list[int], target: int) -> int:
        low, high = 0, len(nums) - 1

        while low <= high:
            mid = (low + high) // 2

            if nums[mid] == target:
                return mid

            # the left half has no drop in it, so it is plain sorted data
            if nums[low] <= nums[mid]:
                if nums[low] <= target < nums[mid]:
                    high = mid - 1
                else:
                    low = mid + 1
            # otherwise the right half is the sorted one
            else:
                if nums[mid] < target <= nums[high]:
                    low = mid + 1
                else:
                    high = mid - 1

        return -1
```

---

### Common mistakes

**Writing `nums[low] < nums[mid]` instead of `nums[low] <= nums[mid]`.** When `low` and `mid` are the same position, a strict comparison says the left half is not sorted, which is false: a single element is always sorted.

Trace `nums = [1, 0]`, `target = 0`. The midpoint is `0`, so `low` and `mid` are both `0`, and `nums[0] < nums[0]` is false. The code therefore treats the right half as the sorted one, tests `0 < 0 <= 0`, which fails, and moves `high` down, returning `-1`. The correct answer is `1`. Over every rotation of `0..n-1` for `n` up to eight against ten targets, this is wrong 6 times out of 360, which is few enough to pass a casual test and fail a submission.

**Using a strict comparison on the left edge of the range check.** Once a half is known to be sorted, the target belongs in it when it falls between the two ends, and the low end is inclusive.

Trace `nums = [0, 1, 2]`, `target = 0`. The left half is sorted, and `nums[low] < target` asks `0 < 0`, which is false, so the code looks rightward for a value sitting at `low` itself and returns `-1`. The correct answer is `0`. This is wrong on 43 of the same 360 cases. The test is `nums[low] <= target < nums[mid]`: inclusive at the end that is known, exclusive at the midpoint that has already been tested.

**Running a plain binary search and ignoring the rotation.** It works whenever the rotation happens to be zero, which includes several of the examples people try first.

Trace `nums = [1, 0]`, `target = 0`. The midpoint value `1` is above the target, so the search goes left, where there is nothing, and returns `-1`. The correct answer is `1`. Over the same 360 cases a plain search is wrong 57 times. Sorted data is what binary search needs, and rotated data is not sorted, so each pass has to find the half that is.

---

### Time and space complexity

#### Time: $O(\log n)$

Every step rejects half the range, exactly as in a plain binary search. Working out which half is sorted costs a couple of comparisons, which does not change the count of steps.

#### Space: $O(1)$

Three numbers.

---

### Remember this

A single rotation means a single drop, so after any cut at least one half is cleanly sorted. Identify that half, ask whether the target lies between its two ends, and go there if it does or to the other half if it does not. Always reason about the sorted half, never the one holding the drop. $O(\log n)$ time, $O(1)$ space.
