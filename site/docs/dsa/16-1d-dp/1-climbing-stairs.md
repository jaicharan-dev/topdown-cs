---
id: 1-climbing-stairs
title: "70. Climbing Stairs"
description: "You arrive at a step from one of two places, so add those two counts"
sidebar_position: 1
sidebar_class_name: sidebar-easy
---

<span className="badge badge--success margin-bottom--md">Easy</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">1D Dynamic Programming</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Space Optimization</span>

> **Problem Statement:** A staircase has `n` steps, and you climb either one or two at a time. Count the distinct ways to reach the top.

---

### Examples

```text
Input:  n = 2
Output: 2

Explanation:
  1 + 1, or 2.
```

```text
Input:  n = 3
Output: 3

Explanation:
  1 + 1 + 1, 1 + 2, or 2 + 1. The last two use the
  same steps in a different order, and both count.
```

```text
Input:  n = 5
Output: 8

Explanation:
  The counts for n = 1 upward run 1, 2, 3, 5, 8,
  which is the Fibonacci sequence shifted along.
```

The order matters, so one step then two is a different way from two then one.

---

### Constraints

```text
1 <= n <= 45
```


### Picture it

Stand on step `n` and look back. You got here from exactly one of two places: step `n - 1` with a single step, or step `n - 2` with a double.

There are no other options, and those two groups of routes never overlap, since they differ in the last move. So:

```text
ways to reach step n
   = ways to reach n - 1
   + ways to reach n - 2
```

Every route to step `n - 1` becomes a distinct route to `n` by adding a small step, and likewise for `n - 2`.

That is the whole of dynamic programming in one sentence: **a big answer written in terms of smaller ones**. Work out the small answers first and the big one assembles itself.

---

### How to think about it

The small cases come first. There is one way to be on step `1`, and two ways to reach step `2`, either two singles or one double.

Then each step upward is one addition. You will recognise the sequence: these are the Fibonacci numbers, arriving through counting rather than through any formula.

**The memory optimisation** is what makes this a good first problem. An array of `n + 1` entries is the obvious implementation, but look at the formula again: it only ever reaches back **two** places. Everything older is dead weight. So two variables are enough, shuffled forward on each step.

That move, noticing how far back the formula actually reaches and keeping only that much, recurs throughout this block. House Robber uses the same trick, and so does Decode Ways.

Solving it the other way round, recursively from `n` downward, computes the same values over and over and takes exponential time unless results are cached. Building upward avoids the question entirely.

---

### Walking through the example

Take `n = 3`.

1. **Step 1** has `1` way: a single step.
2. **Step 2** has `2` ways: two singles, or one double.
3. **Step 3** is `2 + 1 = 3` ways: arriving from step `2` in any of its two ways, or from step `1` in its one way.

The answer is `3`, namely `1+1+1`, `1+2` and `2+1`.

---

### The code

```python
class Solution:
    def climbStairs(self, n: int) -> int:
        if n <= 2:
            return n

        # the formula reaches back only two places, so two variables suffice
        two_back, one_back = 1, 2

        for _ in range(3, n + 1):
            two_back, one_back = one_back, one_back + two_back

        return one_back
```

---

### Common mistakes

**Seeding the two variables at 1 and 2 reversed, or at 0 and 1.** The pair has to hold the answers for one step and two steps before the loop starts.

Trace `n = 1` through `n = 6`. Starting at `0, 1` gives `1, 2, 1, 2, 3, 5` against a correct `1, 2, 3, 5, 8, 13`, which is the right sequence arriving two places late. The values `1` and `2` are the answers for `n = 1` and `n = 2`, and the loop begins at step three.

**Assigning the two variables one at a time.** The second assignment then reads the value the first one just overwrote.

Trace `n = 1` through `n = 7`. Writing `two_back = one_back` followed by `one_back = one_back + two_back` gives `1, 2, 4, 8, 16, 32, 64`. The correct answers are `1, 2, 3, 5, 8, 13, 21`. The second line has become `one_back = 2 * one_back`, which doubles instead of adding. The tuple form on one line reads both old values before writing either.

**Plain recursion with no memo.** Every call splits into two, so the work doubles with each step.

Measured at `n = 32`, both returning `2178309`: the loop finishes in under a microsecond, and plain recursion takes **0.281 seconds** after 7,049,155 calls, about fifty thousand times slower. At the limit of `n = 45` it would be thousands of times worse again. The answer is right; only the cost is wrong, which is why this needs timing rather than tracing.

---

### Time and space complexity

#### Time: $O(n)$

One addition per step.

#### Space: $O(1)$

Two numbers. The array version is $O(n)$ and is worth writing first if the formula is unclear, then reduced once it is.

The plain recursive version, without caching, is $O(2^n)$, because it recomputes the same steps repeatedly. For `n = 40` that is over a billion calls against forty additions.

---

### Remember this

Look backwards from a step: you arrived from one below or two below, so the counts add. Build upward from the small cases instead of recursing downward, and once you see the formula only reaches back two places, drop the array for two variables. $O(n)$ time, $O(1)$ space.
