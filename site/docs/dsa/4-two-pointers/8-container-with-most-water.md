---
id: 8-container-with-most-water
title: "11. Container With Most Water"
description: "Start at both ends and always move the shorter wall inward"
sidebar_position: 8
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Two Pointers</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Opposite Ends</span>

> **Problem Statement:** Each value in `height` is a vertical line standing on the x-axis. Return the largest amount of water two of those lines can hold between them, which is the shorter of the two lines times the distance separating them.

---

### Examples

```text
Input:  height = [1,8,6,2,5,4,8,3,7]
Output: 49

Explanation:
  The best pair is the 8 at index 1 and the 7
  at index 8. They are 7 apart and the shorter
  of them is 7, so the water is 7 x 7 = 49.
```

```text
Input:  height = [1,1]
Output: 1

Explanation:
  Two walls one apart, both of height 1, so the
  water is 1 x 1 = 1. The width is the gap
  between them, not the number of walls, which
  is the case that catches an off by one.
```

```text
Input:  height = [2,3,4,5,18,17,6]
Output: 17

Explanation:
  The tallest pair, 18 and 17, is only 1 apart
  and holds 17. A taller wall is not worth much
  if it has nothing far away to pair with.
```

---

### Constraints

```text
n == height.length
2 <= n <= 10^5
0 <= height[i] <= 10^4
```

A hundred thousand walls is the number that matters. Checking every pair would be around five billion comparisons, so the quadratic answer is out before you write it.

A height can be `0`, which is a wall that holds nothing. The method needs no special case for it.

---

### Picture it

Think of each number as a wall. Pick any two walls and pour water between them.

Two things decide how much water you get:

- **How far apart the walls are.** That is the width of your container.
- **The shorter of the two walls.** Water spills over the shorter one, so whatever the taller wall has above that point is wasted.

So for any two walls:

```text
water = distance between them
        x height of the shorter wall
```

We need the pair that gives the biggest value.

---

### How to think about it

The obvious idea is to try every pair of walls. It works, but with a hundred thousand walls there are far too many pairs and it is much too slow. We want to look at each wall only once.

So start with the widest container possible: the very first wall and the very last wall. This is the one pair we know has the maximum width.

Now we have to move inward, and here is the heart of the problem: **every move makes the container narrower.** We lose width on every single step. The only way to end up with more water is if we get a taller shorter-wall in exchange.

Which of the two walls should we move, then?

- If we move the **taller** wall, the shorter wall stays exactly where it is, still capping the water. We lost width and gained no height, so the result can only get worse. Pointless.
- If we move the **shorter** wall, we throw away the wall that was holding us back. We still lose width, but now there is at least a chance of finding a taller wall and holding more water.

That gives us the rule: **always move the shorter wall inward.** Remember the most water seen so far, and stop when the two walls meet.

And we are not skipping the answer by doing this. The shorter wall has just been measured against the farthest wall it had. Any other partner for it would be closer *and* still capped by the same short height, so it could never do better. Once it has been measured, it is safe to drop.

---

### Walking through the example

`height = [1, 8, 6, 2, 5, 4, 8, 3, 7]`

- Start with the first wall (height `1`) and the last wall (height `7`). Width is `8`, the shorter wall is `1`, so water is `8`. The left wall is the shorter one, so move it right.
- Now the walls are `8` and `7`. Width is `7`, the shorter wall is `7`, so water is `49`. That is our best so far.
- From here the right wall is always the shorter one, so the right side keeps stepping inward. The container keeps getting narrower and nothing beats `49`.

Answer: `49`.

---

### The code

```python
class Solution:
    def maxArea(self, height: list[int]) -> int:
        left = 0
        right = len(height) - 1
        best = 0

        while left < right:
            # the shorter wall decides the water level
            water = (right - left) * min(height[left], height[right])
            best = max(best, water)

            # drop the shorter wall and move inward
            if height[left] < height[right]:
                left += 1
            else:
                right -= 1

        return best
```

---

### Common mistakes

**Moving the taller wall.** Get the comparison the wrong way round and the short wall is never discarded, so it caps every container for the rest of the run. On `height = [1, 8, 6, 2, 5, 4, 8, 3, 7]` the first measurement is `8 x 1 = 8`. Moving the taller wall leaves that `1` in place, and every later pair is capped at `1` while the width only shrinks. The answer comes back as `8` instead of `49`. The shorter wall is the one that has already done its best, so it is the one to drop.

**Using `max` instead of `min` for the water level.** Water spills over the shorter wall, so the taller one does not hold it. Swapping the two makes the function report containers that could not exist: on the same input it returns `56`, which is more water than the real answer, from a pair that would simply drain. If the number you get is larger than the true maximum, this is almost always why.

**Writing the width as `right - left + 1`.** Walls are lines with no thickness, so the width is the gap between two positions and not a count of slots. Walls at index `0` and index `8` are `8` apart, not `9`. The `+ 1` inflates every measurement, and on the same input it returns `56` rather than `49`. The two-element case is the quickest check: `[1, 1]` must give `1`, and the buggy version gives `2`.

---

### Time and space complexity

#### Time: $O(n)$

Look at the loop. On every pass we move either `left` or `right` one step inward, and we stop the moment they meet. So between them the two pointers walk across the array exactly once. Nine walls means eight steps, because the pointers start eight apart and close the gap by one each time. A million walls means about a million steps. Double the input and you double the work, and that straight-line relationship is what $O(n)$ means.

Now compare that with checking every pair of walls. For `n` walls there are about $n^2 / 2$ pairs, so a million walls would be roughly five hundred billion checks. Same answer, but it would never finish. That gap is why we bother with two pointers at all.

#### Space: $O(1)$

Count what we store: `left`, `right`, `best`. Three numbers. Not three per wall. Three in total, whether the input has nine walls or nine million. We never build a new list or copy the array. Memory that stays the same size no matter how big the input gets is called $O(1)$, or constant space. The input array itself does not count here; we only count what *we* add on top of it.

---

### Remember this

Start wide, at both ends. Every step costs you width, so the only wall worth moving is the shorter one, because moving the taller one can never help. Keep the best water you have seen and stop when the pointers meet. One walk across the array and three variables: $O(n)$ time, $O(1)$ space.
