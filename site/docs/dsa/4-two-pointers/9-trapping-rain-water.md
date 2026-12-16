---
id: 9-trapping-rain-water
title: "42. Trapping Rain Water"
description: "Water over a bar is set by the tallest wall each side, so settle the shorter side first"
sidebar_position: 9
sidebar_class_name: sidebar-hard
---

<span className="badge badge--danger margin-bottom--md">Hard</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Two Pointers</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Dynamic Bottleneck</span>

> **Problem Statement:** Each value in `height` is the height of a bar one unit wide. Return how many units of water stay trapped between the bars after rain falls on them.

---

### Examples

```text
Input:  height = [0,1,0,2,1,0,1,3,2,1,2,1]
Output: 6

Explanation:
  The dip at index 2 holds 1, the wide dip from
  index 4 to 6 holds 1 + 2 + 1, and the dip at
  index 9 holds 1. That is 6 units in total.
```

```text
Input:  height = [4,2,0,3,2,5]
Output: 9

Explanation:
  Everything between the 4 and the 5 fills to
  height 4, the shorter of the two walls. The
  bars in between are 2, 0, 3 and 2, so they
  hold 2 + 4 + 1 + 2 = 9.
```

```text
Input:  height = [3,0,3]
Output: 3

Explanation:
  One bar of height 0 between two walls of
  height 3 holds 3. Small, but it is the case
  that catches a total which goes negative
  before it is added up.
```

---

### Constraints

```text
n == height.length
1 <= n <= 2 * 10^4
0 <= height[i] <= 10^5
```

A single bar is a legal input, and it holds nothing. The two-pointer loop handles that without a special case, because `left < right` is false immediately and it returns `0`.

Heights go to `10^5` over `2 x 10^4` bars, so the total can run into the hundreds of millions. That is comfortable in a 64-bit integer and would overflow a 32-bit one in some languages.

---

### Picture it

Forget the whole skyline and stand on one bar. How much water sits on top of **this** bar?

Water sitting above it has to be held in by something on the left and something on the right. The tallest bar to the left and the tallest bar to the right are the two walls, and water fills up to the shorter of those two before spilling over it. Then subtract the bar you are standing on, since it takes up some of that space:

```text
wall = the shorter of
         (tallest bar to the left,
          tallest bar to the right)

water on this bar = wall - this bar's height
```

Add that up over every bar and you have the answer. So the real question is how to know both tallest walls without scanning the whole array for each bar.

---

### How to think about it

The straightforward version precomputes two arrays: the tallest bar to the left of every position, and the tallest to the right. Two sweeps to build them, one to add everything up. It is correct, easy to explain, and costs $O(n)$ extra memory.

Two pointers get the same answer with none of that, and the reason is worth understanding properly.

Walk one pointer in from each end, remembering the tallest bar each one has met so far, as `left_max` and `right_max`. At each step, compare the two bars the pointers are standing on, and **work on the shorter side**.

Say the left bar is the shorter of the two. You do not know the tallest bar on the entire right side, and you do not need to. You know there is a bar over at the right pointer that is **at least as tall as the left bar**, so the true right wall is at least that tall. That means the shorter of the two walls must be `left_max`, and the water on this bar is settled by `left_max` alone. Add it and move on.

That is the key idea: the side with the smaller bar can always be resolved with only the information you already have. The taller side waits.

This is the same bargain as **Container With Most Water**, with the outcome reversed. There, the shorter wall is the limit, so you throw it away to look for something better. Here, the shorter side is the one you can settle, so you bank its water and step past it.

---

### Walking through the example

Take `height = [0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1]`.

1. **Left is `0`, right is `1`.** Left is shorter. `left_max` becomes `0`, so this bar holds `0 - 0 = 0`. Move left in.
2. **Left is `1`, right is `1`.** Not shorter, so work the right side. `right_max` becomes `1`, and that bar holds `1 - 1 = 0`. Move right in.
3. **Left is `1`, right is `2`.** Left is shorter. `left_max` becomes `1`, holding `1 - 1 = 0`. Move left in.
4. **Left is `0`, right is `2`.** Left is shorter, and `left_max` is still `1`, so this bar holds `1 - 0 = 1`. First water found.

The walk carries on this way, each step settling one bar from whichever side is currently shorter, and the total comes to `6`.

---

### The code

```python
class Solution:
    def trap(self, height: list[int]) -> int:
        left, right = 0, len(height) - 1
        left_max, right_max = 0, 0
        total = 0

        while left < right:
            # the shorter side is the one that can be settled now
            if height[left] < height[right]:
                left_max = max(left_max, height[left])
                total += left_max - height[left]
                left += 1
            else:
                right_max = max(right_max, height[right])
                total += right_max - height[right]
                right -= 1

        return total
```

Updating the running maximum before adding the water is what keeps the result from going negative. If the current bar is the tallest seen so far, it becomes the maximum and contributes zero, which is correct: nothing sits on top of the tallest bar.

---

### Common mistakes

**Adding the water before updating the running maximum.** Swap those two lines and a bar taller than anything seen so far contributes a negative amount. On `height = [3, 0, 3]` the first step works the right side, where `right_max` is still `0` and the bar is `3`, so the total starts at `0 - 3 = -3`. The next step adds `3`, and the function returns `0` instead of `3`. On the long example it returns `2` instead of `6`. The maximum has to take the current bar into account first, so the tallest bar contributes exactly zero rather than a negative.

**Settling the taller side instead of the shorter one.** The whole argument depends on direction. Only the shorter side is safe to resolve, because the bar at the other pointer guarantees the far wall is at least that tall. Flip the comparison and you are settling a bar whose real limit you have not established yet, using a running maximum that may still grow. On the long example it returns `5` rather than `6`, quietly one short. A near-miss like that is far harder to spot than a crash.

**Using the shorter of the two current bars as the water level.** This is Container With Most Water's formula brought to the wrong problem, and the two look similar enough that it happens often. The level over a bar is set by the tallest bars on each side, not by the two bars the pointers happen to be standing on right now. On the long example it returns `0`, because the side being settled is the shorter one, so `min(height[left], height[right])` is that bar's own height and every contribution is zero. Use the running maximum for the side you are settling.

---

### Time and space complexity

#### Time: $O(n)$

Each pass moves one pointer inward by one, and neither ever goes back. The gap starts at `n` and closes to nothing, so every bar is settled exactly once.

#### Space: $O(1)$

Two pointers, two running maximums, one total. The precomputed-arrays version does the same work in $O(n)$ memory, so this is the version to reach for when space is being asked about.

---

### Remember this

Water on a bar is the shorter of the two tallest walls either side, minus the bar itself. Walk in from both ends and always settle the shorter side, because a bar at least that tall exists on the other side, so the running maximum you already have is the real limit. $O(n)$ time, $O(1)$ space.
