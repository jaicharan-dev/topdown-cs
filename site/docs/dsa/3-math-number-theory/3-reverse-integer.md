---
id: 3-reverse-integer
title: "7. Reverse Integer"
description: "Move digits from the back of one number to the back of another, checking the range before each push"
sidebar_position: 3
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Math & Number Theory</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Digit Peeling</span>

> **Problem Statement:** Return the signed 32-bit integer `x` with its digits reversed. If the reversed value falls outside the range $[-2^{31}, 2^{31} - 1]$, return `0` instead. You may not use a wider type to hold the intermediate value.

---

### Examples

```text
Input:  x = 123
Output: 321

Explanation:
  Three digits moved from the back of one number
  to the back of another.
```

```text
Input:  x = -123
Output: -321

Explanation:
  The sign is not a digit and does not move. It
  comes off at the start and goes back on at the
  end, with the reversing done on 123.
```

```text
Input:  x = 120
Output: 21

Explanation:
  The trailing zero becomes a leading zero, which
  no number carries, so it simply disappears. The
  arithmetic handles this with no special case:
  0 * 10 + 2 is 2.
```

```text
Input:  x = 1534236469
Output: 0

Explanation:
  A perfectly legal input whose reverse would be
  9646324351, far past the 32-bit ceiling. The
  answer is 0, and the oversized value must never
  be built in order to discover that.
```

That last one is the whole difficulty of this problem, and we come back to it below.

---

### Constraints

```text
-2^31 <= x <= 2^31 - 1
```

The input fits in 32 bits. The output of reversing it does not have to, which is the point: ten digits in, and the reverse of a ten-digit number can be larger than any of them.

---

### Picture it

Reversing a number is moving digits from the back of one pile to the back of another.

```text
x % 10   takes the last digit off x
x // 10  shortens x by that digit
```

Each digit you peel gets pushed onto the end of the result, which means multiplying the result by ten to make room and then adding the digit in. Peel, push, repeat, until nothing is left of `x`.

That part is easy. The actual problem is the second sentence of the question.

---

### How to think about it

You are reversing a 32-bit number, but the reversed version does not have to fit in 32 bits. `1534236469` is a fine input, and its reverse is `9646324351`, which is far too big. The question asks you to detect that and return `0`, without being allowed to store the oversized value anywhere to look at it.

So the check happens **before** the push that would break the range, rather than after it.

It is worth being exact about why, because in Python the two are not actually different. Python integers grow as large as they need to, so building `9646324351` and then noticing it is too big works perfectly well: tested against several thousand inputs, checking after the push and checking before it return the same answer every time. The before-check matters in C++ or Java, where the push itself is the damage. There the value wraps or is undefined the moment it is computed, and by the time you look at it the evidence is gone.

Write it as a before-check anyway. It is what the question is asking for, it is what an interviewer wants to see, and it is the only version that survives being translated into a fixed-width language.

Before multiplying the result by ten and adding a digit, ask whether there is room:

```text
is result greater than
  (the largest allowed value minus the digit)
  divided by ten?
```

If it is, the push would escape the range, so return `0` immediately. If it is not, the push is safe. This way the forbidden value is never actually constructed.

There is also a Python-specific trap. The `%` operator on a negative number does not do what you might expect: `-123 % 10` gives `7`, not `3`, because Python's remainder follows the sign of the divisor. Peeling digits off a negative number directly therefore produces nonsense. Take the sign off at the start, work entirely with the positive value, and put the sign back at the end.

---

### Walking through the example

Take `x = 123`, with the result starting at `0`.

1. **Peel `3`.** There is plenty of room, so push it: the result is `3`, and `x` is now `12`.
2. **Peel `2`.** Push it: the result is `3 * 10 + 2 = 32`, and `x` is now `1`.
3. **Peel `1`.** Push it: the result is `32 * 10 + 1 = 321`, and `x` is now `0`, so the loop ends.

The answer is `321`.

Now picture `x = 1534236469`. The peeling proceeds happily until the result has reached `964632435` and the final digit `1` is waiting to be pushed. The check fires, because ten times that result would clear the 32-bit ceiling, so the function returns `0` without ever building the number.

---

### The code

```python
class Solution:
    def reverse(self, x: int) -> int:
        INT_MAX = 2**31 - 1

        # Python's % follows the sign of the divisor, so strip the sign first
        sign = -1 if x < 0 else 1
        x = abs(x)

        result = 0
        while x:
            digit = x % 10
            x //= 10

            # would this push leave the range? ask before doing it
            if result > (INT_MAX - digit) // 10:
                return 0

            result = result * 10 + digit

        return sign * result
```

The negative end of the 32-bit range is one larger than the positive end, so in principle a negative answer has slightly more room. It never matters here: the only input whose reverse would land in that one-value gap is itself too large to have been a valid input, so checking both signs against the same ceiling is safe.

---

### Common mistakes

**Peeling digits off a negative number directly.** This does not give a wrong answer. It never finishes.

Trace `x = -123`. The first pass takes `-123 % 10`, which in Python is `7` rather than `3`, and `-123 // 10`, which is `-13` because the division rounds down rather than towards zero. Next comes `-13` to `-2`, then `-2` to `-1`. From there `-1 // 10` is `-1` again, for ever, and `-1` is never falsy, so the loop runs until something kills it. Verified: it is still going after sixty passes. Strip the sign first and work on the positive value.

**Leaving the range check out.** Python will not complain, which is exactly the danger: the code looks correct and passes every small test.

Trace `x = 1534236469`, a legal input. The loop reverses it happily into `9646324351` and returns that. The correct answer is `0`. Nothing in the language will stop you, because the ceiling is a rule of this problem rather than a limit of Python integers.

**Reversing the magnitude and forgetting to put the sign back.** Taking `abs(x)` at the start is right, but the sign has to be remembered rather than discarded.

Trace `x = -123`. With the sign taken off and never reapplied, the loop reverses `123` into `321` and returns `321`. The correct answer is `-321`.

---

### Time and space complexity

#### Time: $O(\log x)$

One pass of the loop per digit, and the digit count of a number is its logarithm in base ten. A 32-bit integer has at most ten digits, so this is at most ten passes, each one a handful of arithmetic operations.

#### Space: $O(1)$

A sign, a digit and a running result. The reversed value is built up inside a single number rather than collected into a list of digits, so nothing grows with the input.

---

### Remember this

Peel digits off the back of `x` with `% 10` and `// 10`, and push each one onto the back of the result. Because the reversed value can be too large to hold, test for room before every push rather than checking afterwards. In Python, strip the sign first, because the remainder of a negative number does not give you the digit you expect. $O(\log x)$ time, $O(1)$ space.
