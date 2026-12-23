---
id: 3-house-robber-ii
title: "213. House Robber II"
description: "A circle is two straight lines: one without the first house, one without the last"
sidebar_position: 3
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">1D Dynamic Programming</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Circular Array Decomposition</span>

> **Problem Statement:** The same robbery, except the houses now stand in a circle, so the first and last are neighbours. Return the most money you can take.

---

### Examples

```text
Input:  nums = [2,3,2]
Output: 3

Explanation:
  House 1 alone. Houses 0 and 2 would give 4, but
  in a circle they are neighbours.
```

```text
Input:  nums = [1,2,3,1]
Output: 4

Explanation:
  Houses 0 and 2, giving 1 + 3, the same as the
  row version since those two are not adjacent.
```

```text
Input:  nums = [5]
Output: 5

Explanation:
  A lone house is not its own neighbour, so it
  can be robbed.
```

Dropping either end breaks the circle into a row, and the two slices between them cover every valid choice.

---

### Constraints

```text
1 <= nums.length <= 100
0 <= nums[i] <= 1000
```


### Picture it

The circle adds exactly one new rule: the first and last houses cannot **both** be robbed.

Rather than reworking the algorithm to understand circles, use that rule to split the problem in two. Whatever the best plan is, one of these must be true:

- **It does not include the first house.** Then the houses from the second to the last form a plain row, with no wrap-around to worry about.
- **It does not include the last house.** Then the houses from the first to the second-last form a plain row.

Run the original straight-line solution on each of those and take the larger answer.

The two cases overlap, since a plan using neither end appears in both, and that is harmless: it is considered twice and the maximum is unaffected.

---

### How to think about it

Write the straight-line robber as a helper, then call it twice on two slices.

What makes this valid is that the troublesome pair is **broken** in each slice. Neither slice contains both the first and last house, so the wrap-around constraint cannot be violated, and the ordinary neighbour rule inside each slice is already handled.

The one case needing care is a **single house**. Both slices are then empty, and the helper returns zero, which is wrong: a lone house can be robbed, since it is not its own neighbour. Check for a length of one before slicing.

Two houses need no special treatment. The slices hold one house each, and the larger of them is the answer.

This decomposition is worth recognising on sight, because it recurs. When a circular constraint links the two ends of a line, fixing a decision about one end usually turns it back into a line, and running the line solution twice is cheaper than inventing a circular one.

---

### Walking through the example

Take `nums = [2, 3, 2]`.

**First slice, dropping the first house:** `[3, 2]`. The best is `3`.

**Second slice, dropping the last house:** `[2, 3]`. The best is `3`.

The larger is `3`, which is the answer. Robbing both `2`s would give `4`, but they are neighbours in the circle, so it is not allowed, and that is exactly what the slicing prevented.

---

### The code

```python
class Solution:
    def rob(self, nums: list[int]) -> int:
        # a lone house is not its own neighbour, so it can be robbed
        if len(nums) == 1:
            return nums[0]

        def rob_line(houses: list[int]) -> int:
            two_back, one_back = 0, 0

            for money in houses:
                two_back, one_back = one_back, max(money + two_back, one_back)

            return one_back

        # neither slice contains both the first and the last house
        return max(rob_line(nums[1:]), rob_line(nums[:-1]))
```

---

### Common mistakes

**No guard for a single house.** Both slices of a one-element list are empty.

Trace `nums = [5]`. Without the guard, `nums[1:]` and `nums[:-1]` are both `[]`, so both calls return `0` and the answer is `0`. The correct answer is `5`. A lone house has no neighbour, so nothing stops it being robbed.

**Taking only one of the two slices.** Each slice forbids one end, and the best haul may need the other.

Trace `nums = [1,2,3]`. Returning `rob_line(nums[:-1])`, which drops the last house, gives `2`. The correct answer is `3`, which takes the last house. Dropping the first house instead would be wrong on a different input, which is why both slices are needed and the larger of the two is the answer.

**Ignoring the circle and solving it as a row.** The first and last house are now neighbours, and the row version does not know that.

Trace `nums = [2,3,2]`. Running `rob_line` on the whole list gives `4`, taking the houses at both ends. The correct answer is `3`. On `[2,7,9,3,1]` it gives `12` against a correct `11`. Note that `[1,2,3,1]` gives the right answer either way, because its best haul does not use both ends, so a single example proves nothing here.

---

### Time and space complexity

#### Time: $O(n)$

Two passes over roughly the whole array, which is still linear.

#### Space: $O(n)$ as written, or $O(1)$ with index ranges

The slices copy the array. Passing start and end indices to the helper instead avoids the copies and brings the extra memory down to a few variables, which is the version to mention if asked.

---

### Remember this

A circular constraint on the two ends becomes two straight-line problems: solve once without the first house, once without the last, and take the larger. The overlap between the two cases is harmless. Guard the single-house input, where both slices come out empty. $O(n)$ time.
