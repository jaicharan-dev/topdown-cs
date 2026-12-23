---
id: 8-candy
title: "135. Candy"
description: "Two rules pull in opposite directions, so satisfy one in each direction"
sidebar_position: 8
sidebar_class_name: sidebar-hard
---

<span className="badge badge--danger margin-bottom--md">Hard</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Greedy</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Two-Pass Array</span>

> **Problem Statement:** Children stand in a line, each with a rating. Every child gets at least one sweet, and any child rated higher than a neighbour must get more sweets than that neighbour. Return the fewest sweets needed.

---

### Examples

```text
Input:  ratings = [1,0,2]
Output: 5

Explanation:
  2, 1, 2 sweets. The middle child is rated
  lowest and gets one; both neighbours outrank
  it so both get two.
```

```text
Input:  ratings = [1,2,2]
Output: 4

Explanation:
  1, 2, 1 sweets. Equal ratings impose nothing,
  so the last child can drop back to one.
```

```text
Input:  ratings = [1,2,3,1]
Output: 7

Explanation:
  1, 2, 3, 1 sweets. The child rated 3
  outranks both neighbours, so it needs more
  than each of them.
```

Equal ratings impose no constraint at all, which is what the second example shows: neither of the two 2s has to beat the other.

---

### Constraints

```text
n == ratings.length
1 <= n <= 2 * 10^4
0 <= ratings[i] <= 2 * 10^4
```


### Picture it

The difficulty is that each child is constrained from **both sides**, and the two constraints fight each other. Deciding a child's sweets by looking left can break the rule on the right, and fixing that can break the rule on the left again.

The way out is to stop trying to satisfy both at once. Handle them **one direction at a time**:

```text
pass one, left to right:
  fix every "higher than the
  child on my left"

pass two, right to left:
  fix every "higher than the
  child on my right"
```

Then combine. For each child, take the larger of the two demands, because a number that satisfies the bigger requirement automatically satisfies the smaller one.

---

### How to think about it

Give everyone one sweet to start, which satisfies the at-least-one rule.

**Pass one, walking right.** If a child is rated higher than the one on their left, they must get more than that child, so set their count to the left neighbour's plus one. If not, leave them alone: the rule says nothing about equal or lower ratings.

**Pass two, walking left.** If a child is rated higher than the one on their right, they need more than that child too. Now take the **larger** of what they already have and the right neighbour's plus one, rather than overwriting. Overwriting is the classic bug: it would throw away the left-hand requirement that pass one established.

Adding up the final counts gives the answer.

**Why this is minimal**, which is the part an interviewer will press on: every increase made was forced by a rule, so no child ends up with more than some constraint demanded. And no constraint is left unsatisfied, since each pass covers one direction completely and the `max` preserves the other. Forced plus complete means minimal.

Note that equal ratings carry no obligation at all. Two neighbours with the same rating may both hold one sweet, which is a case people often over-constrain.

---

### Walking through the example

Take `ratings = [1, 0, 2]`, starting with `[1, 1, 1]`.

**Pass one, left to right:**

- Child `1` has rating `0`, not higher than the `1` on its left, so it stays at `1`.
- Child `2` has rating `2`, higher than the `0` on its left, so it gets `1 + 1 = 2`.

The counts are `[1, 1, 2]`.

**Pass two, right to left:**

- Child `1` has rating `0`, not higher than the `2` on its right, so it stays at `1`.
- Child `0` has rating `1`, higher than the `0` on its right, so it needs at least `1 + 1 = 2`. It currently holds `1`, so take the larger: `2`.

The counts are `[2, 1, 2]`, totalling `5`.

That is exactly right: the middle child has the lowest rating and holds the fewest sweets, and both neighbours hold more.

---

### The code

```python
class Solution:
    def candy(self, ratings: list[int]) -> int:
        n = len(ratings)
        sweets = [1] * n   # everyone gets at least one

        # left to right: satisfy "higher than my left neighbour"
        for i in range(1, n):
            if ratings[i] > ratings[i - 1]:
                sweets[i] = sweets[i - 1] + 1

        # right to left: satisfy "higher than my right neighbour"
        for i in range(n - 2, -1, -1):
            if ratings[i] > ratings[i + 1]:
                # max, not assignment, or the left-hand rule is undone
                sweets[i] = max(sweets[i], sweets[i + 1] + 1)

        return sum(sweets)
```

---

### Common mistakes

**Assigning rather than taking the maximum in the second pass.** The second pass must respect what the first one established.

Trace `ratings = [1,2,3,1]`. After the left-to-right pass the sweets are `1, 2, 3, 1`. The right-to-left pass sees `3 > 1` at index 2 and, with a plain assignment, sets that child to `2`, giving a total of `6` with the handout `1, 2, 2, 1`. The correct answer is `7`. That handout is not even valid: the child rated 3 now has the same two sweets as the child rated 2 on its left. `max` is what keeps both rules satisfied at once.

**Doing only the left-to-right pass.** That satisfies the rule against the left neighbour and says nothing about the right.

Trace `ratings = [1,0,2]`. The single pass gives `1, 1, 2`, totalling `4`. The correct answer is `5`: the first child is rated above the second and has the same number of sweets. On `[1,3,2,2,1]` it gives `6` against a correct `7`. The two directions are two separate rules and each needs its own pass.

**Starting everyone at zero sweets.** Every child gets at least one, which is a floor, not a starting point for the arithmetic.

Trace `ratings = [1,0,2]`. With `sweets = [0] * n` the total is `2`. The correct answer is `5`. On `[1,2,2]` it gives `1` against a correct `4`. The `1` in `[1] * n` is both the minimum each child is owed and the base that every comparison builds on.

---

### Time and space complexity

#### Time: $O(n)$

Three passes: one each way and one to total.

#### Space: $O(n)$

The array of counts. There is a cleverer $O(1)$ solution that counts the lengths of rising and falling runs as it goes, which is worth naming as a follow-up, but it is considerably harder to get right.

---

### Remember this

Two rules pulling in opposite directions become easy once they are handled separately: one left-to-right pass for the left-hand rule, one right-to-left pass for the right-hand rule, combined with `max` so neither undoes the other. Using assignment instead of `max` in the second pass is the standard bug. Every increase is forced and every rule is covered, which is why the total is minimal. $O(n)$ time and space.
