---
id: 5-decode-ways
title: "91. Decode Ways"
description: "Climbing Stairs where some of the steps are not allowed"
sidebar_position: 5
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">1D Dynamic Programming</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Conditional Transitions</span>

> **Problem Statement:** Letters are encoded as numbers, `A` as `1` through `Z` as `26`. Given a string of digits, count the ways it can be split back into letters. A group starting with `0` decodes to nothing.

---

### Examples

```text
Input:  s = "12"
Output: 2

Explanation:
  "1 2" is AB and "12" is L.
```

```text
Input:  s = "226"
Output: 3

Explanation:
  "2 2 6" is BBF, "22 6" is VF, and "2 26" is BZ.
```

```text
Input:  s = "06"
Output: 0

Explanation:
  A group cannot start with 0, and "06" is not a
  valid two-digit group either.
```

A `0` can only ever be the second digit of a group, which is what makes this more than counting stairs.

---

### Constraints

```text
1 <= s.length <= 100
s consists of digits only.
```


### Picture it

Stand at a position in the string and look back, exactly as in Climbing Stairs. You arrived here by decoding either:

- **One digit**, if that digit is not `0`, or
- **Two digits**, if the pair reads between `10` and `26`.

So the count at this position is the count from one back plus the count from two back, but only counting the moves that are actually legal:

```text
ways(i) = ways(i - 1)  if the single digit works
        + ways(i - 2)  if the pair works
```

That is the same formula as Climbing Stairs with two conditions attached. If neither move is legal, the count is zero, and that zero spreads forward and correctly kills the whole string.

---

### How to think about it

Two variables again, since the formula reaches back two places.

**The single-digit move** is legal unless the digit is `0`. Zero is never a letter on its own, and a `0` can only ever appear as the second half of `10` or `20`.

**The two-digit move** is legal when the pair is at least `10` and at most `26`. The lower bound rules out pairs starting with `0`, like `06`, which the problem explicitly forbids.

The starting value is the one to think about. Before any digits are read there is exactly **one** way to decode nothing, the empty decoding, and that `1` is what lets the first valid digit come out as `1` rather than `0`. Setting it to zero makes everything zero.

A string beginning with `0` cannot be decoded at all, which falls out naturally: the first digit fails the single-digit test, there is no pair yet, so the count becomes zero and stays there.

---

### Walking through the example

Take `s = "226"`, with "ways to decode nothing" as `1` and the previous position also `1`.

1. **Digit `2`.** The single digit is fine, so it inherits `1` way. There is no pair yet. Count `1`, matching the only reading `B`.
2. **Digit `2`.** The single digit is fine, contributing the previous count of `1`. The pair `22` is between `10` and `26`, contributing the count from two back, `1`. Total `2`: `BB` and `V`.
3. **Digit `6`.** The single digit is fine, contributing `2`. The pair `26` is in range, contributing the count from two back, `1`. Total `3`.

The answer is `3`: `BBF`, `VF` and `BZ`.

Now take `"06"`. The first digit is `0`, so the single-digit move is illegal, no pair exists, and the count becomes `0` immediately.

---

### The code

```python
class Solution:
    def numDecodings(self, s: str) -> int:
        # one way to decode nothing, which seeds the first real digit
        two_back, one_back = 1, 1

        for i in range(len(s)):
            current = 0

            # one digit, unless it is a zero
            if s[i] != "0":
                current += one_back

            # two digits, if they read between 10 and 26
            if i > 0 and "10" <= s[i - 1:i + 1] <= "26":
                current += two_back

            two_back, one_back = one_back, current

        return one_back
```

Comparing the two-character slice as a string works because both halves are digits of equal length, so the ordering matches the numeric one.

---

### Common mistakes

**Not resetting the running count to zero each step.** `current` has to start fresh at every digit.

Trace `s = "12"`. Declaring `current = 0` outside the loop gives `3`. The correct answer is `2`. On `"226"` it gives `7` against a correct `3`, and on `"111"` also `7`. The old value is carried into the new sum, so the count grows roughly twice as fast as it should.

**Counting a `0` as a letter on its own.** No letter is encoded as `0`.

Trace `s = "06"`. Without the `s[i] != "0"` test the answer is `1`. The correct answer is `0`. On `"10"` it gives `2` against a correct `1`, and on `"2101"` it gives `3` against a correct `1`. A zero contributes nothing by itself and is only ever valid as the second digit of `10` or `20`.

**Dropping the lower bound on the two-digit group.** A group between `01` and `09` is not a letter.

Trace `s = "06"`. Testing only `int(s[i-1:i+1]) <= 26` makes `"06"` count as a valid pair, giving `1`. The correct answer is `0`. On `"101"` it gives `2` against a correct `1`, and on `"2101"` it gives `3` against a correct `1`. Comparing the two characters as strings against `"10"` and `"26"` handles both ends at once, since `"06" < "10"`.

---

### Time and space complexity

#### Time: $O(n)$

One pass with a couple of comparisons per digit.

#### Space: $O(1)$

Two counts. The array version is $O(n)$ and is the natural first draft.

---

### Remember this

This is Climbing Stairs with the steps conditional: come from one digit back when that digit is not `0`, and from two back when the pair reads `10` to `26`. Seed the count with `1` for the empty decoding, or the first digit contributes nothing. A count of zero propagates forward and correctly rules out an undecodable string. $O(n)$ time, $O(1)$ space.
