---
id: 9-longest-valid-parentheses
title: "32. Longest Valid Parentheses"
description: "Keep the position where the current good run would have to start"
sidebar_position: 9
sidebar_class_name: sidebar-hard
---

<span className="badge badge--danger margin-bottom--md">Hard</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Stacks</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Index Stack</span>

> **Problem Statement:** Return the length of the longest unbroken stretch of `s` that is properly balanced. The string holds only `(` and `)`, and may be empty.

---

### Examples

```text
Input:  s = "(()"
Output: 2

Explanation:
  The last two characters form a balanced pair.
  The opening bracket at the front never closes,
  so it cannot be part of any answer.
```

```text
Input:  s = ")()())"
Output: 4

Explanation:
  The stretch from index 1 to index 4 is "()()",
  four characters long. The closers at each end
  have nothing to match them.
```

```text
Input:  s = ""
Output: 0

Explanation:
  Nothing to balance, so the answer is 0. The
  constraints allow an empty string, so the code
  has to survive it without special handling.
```

Note that the answer is a length of unbroken text, not a count of matched pairs scattered about. That distinction is the second mistake below.

---

### Constraints

```text
0 <= s.length <= 3 * 10^4
s[i] is either '(' or ')'.
```


### Picture it

Checking whether brackets are balanced is easy. Measuring the longest balanced **stretch** is harder, because you need to know where each good run begins, not just whether one exists.

Think of an unmatched `)` as a wall. Nothing on its left can ever join up with anything on its right, because the `)` itself can never be matched. So every unmatched `)` chops the string into separate territories, and the answer is the longest good run inside one territory.

That gives the thing to keep track of: **the position of the wall behind you**. Once you know that, the length of the run ending at the current position is just the distance back to the wall.

---

### How to think about it

Use a stack of positions, and keep the wall at the bottom of it. Start the stack holding `-1`, standing for an imaginary wall just before the string begins.

Then:

**On a `(`**, push its position. It is an opener waiting to be matched.

**On a `)`**, pop. What happens next depends on what is left:

- **The stack is now empty.** The thing you popped was the wall, which means this `)` had no opener to match. It becomes the new wall, so push its own position.
- **The stack is not empty.** This `)` matched a real opener, so a valid run ends here. Its length is the current position minus whatever position is now on top, because that is either the wall or an opener still waiting, and either way the good run starts just after it.

The subtraction is the elegant part. You never have to count matched pairs: the distance to the top of the stack is the answer automatically, including all the nested pairs inside.

---

### Walking through the example

Take `s = ")()())"`, with the stack starting as `-1`.

1. **Position 0 is `)`.** Pop the `-1`, leaving the stack empty. So this is an unmatched closer: push `0` as the new wall. The stack is `0`.
2. **Position 1 is `(`.** Push it. The stack is `0, 1`.
3. **Position 2 is `)`.** Pop the `1`, leaving `0` on top. A run ends here of length `2 - 0 = 2`. Best so far is `2`.
4. **Position 3 is `(`.** Push it. The stack is `0, 3`.
5. **Position 4 is `)`.** Pop the `3`, leaving `0`. The run length is `4 - 0 = 4`, which correctly counts both pairs, `()()`. Best is now `4`.
6. **Position 5 is `)`.** Pop the `0`, leaving the stack empty, so this is unmatched. Push `5` as the new wall.

The answer is `4`.

---

### The code

```python
class Solution:
    def longestValidParentheses(self, s: str) -> int:
        best = 0
        stack = [-1]   # the position just before the current run

        for i, ch in enumerate(s):
            if ch == "(":
                stack.append(i)
                continue

            stack.pop()

            if not stack:
                stack.append(i)   # unmatched closer, so the run restarts here
            else:
                best = max(best, i - stack[-1])

        return best
```

---

### Common mistakes

**Starting the stack empty instead of with `-1`.** The length of a stretch is measured from the position just before it began, so something has to stand for "just before the string started".

Trace `s = "()"`. With an empty stack, the `(` at index `0` is pushed. The `)` at index `1` pops it, leaving the stack empty, and with nothing to measure from the code falls back to measuring from `0`, giving a length of `1`. The correct answer is `2`. Checked across every string of brackets up to length eight, this gets 232 of the 510 of them wrong. Seeding the stack with `-1` makes the first measurement `1 - (-1)`, which is `2`.

**Counting matched pairs with a single left-to-right scan.** Counting openers and closers and resetting when the closers get ahead is a real technique for this problem, but only when it is run in both directions. One direction alone cannot see a stretch that is held open by an opener that never closes.

Trace `s = "(()"`. Going left to right the counts reach two openers and one closer and never become equal again, so the scan records nothing and returns `0`. The correct answer is `2`. Running the same scan right to left catches it, which is why that solution always comes in pairs.

**Not restarting the base after an unmatched closer.** When a `)` empties the stack it is not part of any valid stretch, and it becomes the new boundary that later stretches are measured from.

Trace `s = ")()"`. The first `)` pops the `-1`, leaving the stack empty. Without pushing the index of that `)` as a new base, the next measurement reaches for `stack[-1]` on an empty stack and raises `IndexError: list index out of range`. The correct answer is `2`.

---

### Time and space complexity

#### Time: $O(n)$

One pass, with at most one push and one pop per character.

#### Space: $O(n)$

The stack. A string of nothing but `(` pushes every position before anything is popped.

There is a second well-known solution that sweeps left to right counting openers and closers, then sweeps right to left doing the same, which gets the answer in $O(1)$ space. It is a neat trick, but the reasoning behind why two sweeps are needed is harder to reconstruct under pressure than the wall idea here.

---

### Remember this

An unmatched `)` is a wall that nothing can reach across, so keep its position at the bottom of the stack, seeded with `-1`. Push openers, pop on a closer, and if the stack empties the closer becomes the new wall. Otherwise the run ending here is the distance from the current position back to whatever the stack now shows. $O(n)$ time, $O(n)$ space.
