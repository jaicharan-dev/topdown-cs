---
id: 2-longest-repeating-character-replacement
title: "424. Longest Repeating Character Replacement"
description: "Keep the most common letter and ask whether changing the rest fits the budget"
sidebar_position: 2
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Sliding Window</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Dynamic Window</span>

> **Problem Statement:** You are given a string `s` of uppercase letters and a budget `k`. You may change up to `k` characters into any other letters. Find the length of the longest stretch you can turn into a single repeated letter.

---

### Examples

```text
Input:  s = "ABAB", k = 2
Output: 4

Explanation:
  Change both Bs into As and the whole string
  is one repeated letter. Length 4.
```

```text
Input:  s = "AABABBA", k = 1
Output: 4

Explanation:
  The best stretch is AABA, which is 4 long and
  has three As, so one change turns it into
  AAAA. Any 5 long stretch here would need two.
```

```text
Input:  s = "ABCDE", k = 1
Output: 2

Explanation:
  Every letter is different, so a stretch of
  length L needs L - 1 changes. With a budget
  of 1 the answer is 2, not 1. A window is
  always allowed to spend its whole budget.
```

---

### Constraints

```text
1 <= s.length <= 10^5
s consists of only uppercase English letters.
0 <= k <= s.length
```

`k` can be `0`, meaning no changes at all, which reduces the problem to the longest run of one repeated letter. It can also be as large as the whole string, in which case the answer is the whole string.

Only 26 possible letters is what keeps the counts at constant size.

---

### Picture it

Take any stretch of the string. If you were going to turn it into one repeated letter, which letter would you pick?

Whichever one already appears the most, obviously. Every other character in that stretch has to be changed, and the most common letter leaves you the fewest changes to make.

So for a stretch to be achievable:

```text
changes needed =
    length of the stretch
    - count of its most common letter
```

and that number has to be within `k`. Otherwise the stretch costs more changes than you are allowed, and it is out of reach.

---

### How to think about it

Slide a window along, keeping a count of each letter inside it.

Stretch the right edge forward and add the new letter to the counts. Then test the rule above. If the changes needed exceed `k`, the window is too expensive, so pull the left edge in by one and drop that letter from the counts. Record the best window size you have seen.

**The part that looks wrong.** The usual way to write this keeps a `max_count` that only ever increases, and never recalculates it when the window shrinks. It looks like a bug, because after shrinking, `max_count` may be larger than any letter actually in the window.

It is fine, and here is why. A stale `max_count` can only make the window look *cheaper* than it is, so the window never shrinks when it should have. But the window can only ever record a new best when it **grows**, and it only grows when a genuine letter count rises high enough to allow it. A stale value can keep the window the same size as it slides, but it can never push the answer above a size that was truly achievable.

So the window slides rather than shrinking, which is also what keeps this to a single pass.

---

### Walking through the example

Take `s = "AABABBA"` with `k = 1`.

1. **`A`.** Window `A`, most common count `1`, changes needed `0`. Fits. Best is `1`.
2. **`A`.** Window `AA`, count `2`, changes `0`. Fits. Best is `2`.
3. **`B`.** Window `AAB`, most common is `A` at `2`, changes `1`. Fits the budget exactly. Best is `3`.
4. **`A`.** Window `AABA`, `A` is now `3`, changes `1`. Still fits. Best is `4`.
5. **`B`.** Window `AABAB`, `A` is `3`, length `5`, changes `2`. Over budget, so the left edge moves in, dropping an `A`. The window becomes `ABAB`, length `4`.
6. **`B`** and the final **`A`** carry on sliding, and nothing ever beats `4`.

The answer is `4`, which is `AABA` with its single `B` changed to an `A`.

---

### The code

```python
from collections import defaultdict

class Solution:
    def characterReplacement(self, s: str, k: int) -> int:
        counts = defaultdict(int)
        left = 0
        max_count = 0
        best = 0

        for right, ch in enumerate(s):
            counts[ch] += 1
            max_count = max(max_count, counts[ch])

            # everything but the most common letter has to be changed
            if (right - left + 1) - max_count > k:
                counts[s[left]] -= 1
                left += 1

            best = max(best, right - left + 1)

        return best
```

Note the `if` rather than a `while`. The left edge moves at most one step per character, which is what makes the window slide instead of collapsing.

---

### Common mistakes

**Testing `> k` as `>= k`.** The budget is what you are allowed to spend, not what you must stay under. Writing `if (right - left + 1) - max_count >= k` shrinks a window that is exactly affordable. On `s = "AABABBA"` with `k = 1`, the window `AAB` needs exactly one change, which is allowed, but the `>=` test evicts it anyway. The answer comes back as `2` instead of `4`. On `"ABAB"` with `k = 2` it gives `3` instead of `4`. Shrink only when the cost has gone past the budget.

**Recording the best before the shrink rather than after.** The window is measured while it is still over budget, so the function reports a stretch it could not actually afford. On `"AABABBA"` with `k = 1`, the window reaches `AABAB`, which is 5 long and needs 2 changes. Measured before the left edge moves, that 5 is recorded and returned. The real answer is `4`. Measure after the window has been made legal again.

**Not decrementing the count when the left edge moves.** The letter leaving the window has to leave the counts too. Skip `counts[s[left]] -= 1` and the tallies describe letters that are no longer there, so the window looks cheaper than it is and never shrinks enough. On `"AABABBA"` with `k = 1` it returns `5` instead of `4`. This one is easy to miss because the `max_count` high-water mark is deliberately never recalculated, which can make a stale count look like a design decision rather than a bug.

---

### Time and space complexity

#### Time: $O(n)$

Each character enters the window once and leaves at most once. Everything inside the loop is counter arithmetic, which is constant.

#### Space: $O(1)$

The counts hold at most 26 entries, one per uppercase letter, regardless of how long the string is.

---

### Remember this

A stretch is achievable when its length minus the count of its most common letter is within `k`. Slide a window and test exactly that. The high-water `max_count` is deliberately never recalculated: it can only stop the window shrinking, and since a new best requires genuine growth, the answer stays correct. $O(n)$ time, $O(1)$ space.
