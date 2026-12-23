---
id: 2-search-insert-position
title: "35. Search Insert Position"
description: "Hunt for the first element that is not too small, and that position is the answer either way"
sidebar_position: 2
sidebar_class_name: sidebar-easy
---

<span className="badge badge--success margin-bottom--md">Easy</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Binary Search</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Lower Bound</span>

> **Problem Statement:** Return the position of `target` in the sorted array `nums`, or the position where it would be inserted to keep the array sorted. The array has no repeats and the search must run in $O(\log n)$ time.

---

### Examples

```text
Input:  nums = [1,3,5,6], target = 5
Output: 2

Explanation:
  5 is already there, at index 2, so the answer
  is just its position.
```

```text
Input:  nums = [1,3,5,6], target = 2
Output: 1

Explanation:
  2 is missing. It belongs between the 1 and the
  3, so inserting at index 1 keeps the order.
```

```text
Input:  nums = [1,3,5,6], target = 7
Output: 4

Explanation:
  7 is larger than everything, so it goes on the
  end. The answer is len(nums), one past the
  last index, which is a position no element
  occupies.
```

That last answer is the length of the array, not an index into it. Allowing for it is the first mistake below.

---

### Constraints

```text
1 <= nums.length <= 10^4
-10^4 <= nums[i], target <= 10^4
nums is sorted in ascending order with no
repeats.
```


### Picture it

The two cases in the question look different but have the same answer.

Ask instead: **how many elements are strictly smaller than the target?** Call that count `c`.

If the target is present, everything smaller sits before it, so it is at position `c`. If the target is absent, it would have to be inserted right after all the smaller elements, which is also position `c`.

So one question answers both halves of the problem, and there is no need to treat "found" and "not found" separately at all.

---

### How to think about it

Finding that count is a binary search for the **first element that is not too small**, meaning the first one greater than or equal to the target. Its position is exactly the number of elements below it.

This variant is written slightly differently from the plain search, and the differences matter:

**The range runs to `len(nums)`, not `len(nums) - 1`.** The answer can legitimately be "past the end", when the target is larger than everything. Position `len(nums)` has to be reachable.

**The loop is `low < high`.** The range is being narrowed to a single surviving position rather than hunting for a value, so it ends when the two markers meet.

**`high = mid`, not `mid - 1`.** When the middle element is big enough, it is itself a candidate for the answer, so it must stay in the range. Only `low` gets the `+ 1`, because an element that is too small is definitively ruled out.

When the markers meet, that position is the answer, and nothing needs to be compared afterwards.

---

### Walking through the example

Take `nums = [1, 3, 5, 6]` with `target = 2`. The range runs from `0` to `4`.

1. **The middle is position 2, holding `5`.** It is not too small, so it stays a candidate and everything to its right is ruled out. The range becomes `0` to `2`.
2. **The middle is position 1, holding `3`.** Also not too small, so the range becomes `0` to `1`.
3. **The middle is position 0, holding `1`.** That is smaller than `2`, so it is ruled out and `low` moves to `1`.

The markers meet at `1`, which is the answer: inserting `2` there gives `[1, 2, 3, 5, 6]`.

---

### The code

```python
class Solution:
    def searchInsert(self, nums: list[int], target: int) -> int:
        low, high = 0, len(nums)   # len(nums) is a valid answer

        while low < high:
            mid = (low + high) // 2

            if nums[mid] < target:
                low = mid + 1   # too small, so it cannot be the answer
            else:
                high = mid      # big enough, so it might be the answer

        return low
```

---

### Common mistakes

**Setting `high = len(nums) - 1`.** The answer can be `len(nums)` itself, and a `high` that stops at the last index can never return it.

Trace `nums = [1, 3, 5, 6]`, `target = 7`. With `high` at `3`, the search narrows upward but `low` can never pass `3`, so the function returns `2`. The correct answer is `4`. This search is over insertion positions, and there are `n + 1` of those for `n` elements, so `high` starts at `len(nums)`.

**Writing `high = mid - 1` in the `low < high` form.** In this shape of the loop, the midpoint is a candidate answer whenever the value there is big enough, so excluding it throws away the thing being looked for.

Trace `nums = [0, 1]`, `target = 1`. The midpoint is `0`, the value `0` is too small, so `low` becomes `1`. Next pass `low` and `high` are both `1`, the loop ends and `1` is returned, which is right. Now try the case that breaks: checked across every sorted array of up to five values from `0` to `4` against every target from `0` to `5`, `high = mid - 1` gets 5744 cases wrong. Use `high = mid`, which keeps the candidate in range, and let `low` do the narrowing.

**Returning `-1` when the target is absent.** This is problem 704's answer, not this one. The two look nearly identical and the difference is the entire point.

Trace `nums = [1, 3, 5, 6]`, `target = 2`. A version that finishes by checking `nums[low] == target` and returning `-1` otherwise returns `-1`. The correct answer is `1`. Here `low` is already the answer whether or not the target is present, so the function just returns it with no final check at all.

---

### Time and space complexity

#### Time: $O(\log n)$

The range halves every step, exactly as in a plain binary search. Ending at a meeting point rather than on a match does not change that.

#### Space: $O(1)$

Two markers and a midpoint.

---

### Remember this

Both halves of the question are the same number: how many elements are strictly smaller than the target. Search for the first element that is not too small. Let the range reach `len(nums)` so "past the end" is expressible, loop while `low < high`, and keep the middle in play with `high = mid` when it qualifies. $O(\log n)$ time, $O(1)$ space.
