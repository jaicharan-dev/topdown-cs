---
id: 1-valid-anagram
title: "242. Valid Anagram"
description: "Count the letters of one word, then let the other word spend them"
sidebar_position: 1
sidebar_class_name: sidebar-easy
---

<span className="badge badge--success margin-bottom--md">Easy</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Strings</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Frequency Array</span>

> **Problem Statement:** Return `true` if `t` is a rearrangement of `s`, using exactly the same letters the same number of times. Order does not matter, so `"nagaram"` counts as a rearrangement of `"anagram"`.

---

### Examples

```text
Input:  s = "anagram", t = "nagaram"
Output: true

Explanation:
  Both words use three a, and one each of n, g,
  r and m. Same letters and same counts, so one
  is a rearrangement of the other.
```

```text
Input:  s = "rat", t = "car"
Output: false

Explanation:
  Both are three letters long, but t has a c
  that s never had. One letter out of place is
  enough to settle it.
```

```text
Input:  s = "aa", t = "a"
Output: false

Explanation:
  t is shorter, so it cannot use every letter
  of s. This is the case that catches a solution
  which only checks that t never asks for a
  letter s does not have.
```

That last one is small but it is the one worth remembering, and we come back to it below.

---

### Constraints

```text
1 <= s.length, t.length <= 5 * 10^4
s and t consist of lowercase English letters.
```

Only 26 letters are possible, so the counts fit in a fixed amount of memory no matter how long the strings are.

---

### Picture it

Anagrams are not about order at all. They are about stock.

Imagine the first word hands you a basket: three `a`, one `g`, one `m`, one `n`, one `r`. Now the second word walks through and takes one letter out of the basket for each letter it contains. If it ever reaches for a letter that is not there, the words cannot be anagrams. If it empties the basket exactly, they are.

---

### How to think about it

Sorting both strings and comparing them works, and it is a single line of code. It is a perfectly good answer, but it costs $O(n \log n)$ because of the sorting, and this problem does not need that much.

Counting is cheaper. Build a count of every letter in `s`, then walk `t` and subtract. If any count drops below zero, `t` has more of some letter than `s` had, so the answer is `false` immediately.

Start by comparing lengths. If they differ, the answer is `false` and you are done. That check is not just a shortcut: it is what makes the subtraction enough on its own. With equal lengths, if `t` never over-spends any letter, it cannot have under-spent one either, because the totals have to match. So you never need a second pass to confirm the basket is empty.

---

### Walking through the example

Take `s = "anagram"` and `t = "nagaram"`.

1. **Lengths match**, both are `7`, so carry on.
2. **Count `s`:** three `a`, one each of `n`, `g`, `r`, `m`.
3. **Spend `t`:** `n` leaves none, `a` drops to two, `g` leaves none, `a` drops to one, `r` leaves none, `a` drops to zero, `m` leaves none.

Nothing ever went negative, so the answer is `true`.

If `t` had been `"nagaramm"`, the lengths would differ and it would have failed at step one. If it had been `"nagarbm"`, the `b` would have gone negative and failed at step three.

---

### The code

```python
from collections import Counter

class Solution:
    def isAnagram(self, s: str, t: str) -> bool:
        # different lengths can never be anagrams
        if len(s) != len(t):
            return False

        counts = Counter(s)

        for ch in t:
            counts[ch] -= 1
            # t wants more of this letter than s had
            if counts[ch] < 0:
                return False

        return True
```

---

### Common mistakes

**Leaving out the length check.** Subtracting alone is not enough, because it only ever catches `t` asking for too much of a letter. It cannot catch `t` asking for too little.

Trace `s = "aa"`, `t = "a"` without the check. The count starts at `a: 2`. Walking `t` subtracts one `a`, leaving `a: 1`. Nothing went negative, so the loop ends and the code returns `true`. The correct answer is `false`. The length check is what makes one-sided subtraction sufficient: with equal lengths, nothing over-spent means nothing under-spent either.

**Comparing sets instead of counts.** A set records which letters appear and throws away how many times.

Trace `s = "aab"`, `t = "abb"`. Both give the set `{a, b}`, so the comparison succeeds and the code returns `true`. The correct answer is `false`, because `s` has two `a` and one `b` while `t` has the reverse.

**Using a plain dictionary instead of `Counter`.** `Counter` returns `0` for a key it has never seen. A plain dictionary raises instead.

Trace `s = "ab"`, `t = "ac"`. The counts are `{a: 1, b: 1}`. Walking `t`, the `a` subtracts cleanly to `0`. Then `c` is looked up, is not there, and `counts[ch] -= 1` raises `KeyError: 'c'`. The answer should have been `false`, not a crash. Either use `Counter`, or reach for the key with `counts.get(ch, 0)`.

---

### Time and space complexity

#### Time: $O(n)$

Counting `s` reads it once. Spending `t` reads it once. Every step inside those loops is a dictionary read or write, which does not get slower as the dictionary fills. Two passes over strings of length `n` is $O(n)$.

That is the gain over sorting, which would be $O(n \log n)$.

#### Space: $O(k)$

The counter holds one entry per distinct letter, where `k` is the size of the alphabet. For lowercase English that is at most 26 entries no matter how long the strings are, so it is effectively $O(1)$.

If the input is full Unicode, `k` grows with the number of distinct characters actually used, which is where this differs from the fixed array of 26 slots that interviewers sometimes ask for.

---

### Remember this

Anagrams are the same letters in the same quantities, so count rather than sort. Check the lengths first, count the letters of `s`, then subtract the letters of `t` and fail the moment a count goes negative. Equal lengths plus no over-spending is all the proof you need. $O(n)$ time, $O(k)$ space for the alphabet.
