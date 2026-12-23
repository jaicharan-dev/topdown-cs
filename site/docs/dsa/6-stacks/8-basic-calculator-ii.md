---
id: 8-basic-calculator-ii
title: "227. Basic Calculator II"
description: "Addition can wait on a stack, multiplication cannot wait at all"
sidebar_position: 8
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Stacks</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Operator Precedence</span>

> **Problem Statement:** Evaluate the arithmetic expression in the string `s`. It holds non-negative integers, the operators `+`, `-`, `*` and `/`, and spaces. Multiplication and division bind tighter than addition and subtraction, division truncates towards zero, and you may not call a built-in expression evaluator.

---

### Examples

```text
Input:  s = "3+2*2"
Output: 7

Explanation:
  The 2*2 binds tighter and is worked out first,
  giving 4, and then 3 + 4 is 7. Reading strictly
  left to right would give 10, which is wrong.
```

```text
Input:  s = " 3/2 "
Output: 1

Explanation:
  3 divided by 2 is 1.5, cut to 1. The spaces at
  both ends belong to nothing and have to be
  stepped over rather than treated as the end of
  a number.
```

```text
Input:  s = "3+5 / 2"
Output: 5

Explanation:
  The spaces sit between the number and the
  operator, so the 5 and the / are not adjacent.
  5 / 2 is 2, and 3 + 2 is 5.
```

Those spaces in the last example are not decoration. They are the second mistake below.

---

### Constraints

```text
1 <= s.length <= 3 * 10^5
s holds integers and the operators '+-*/'
separated by some number of spaces.
Every integer is in the range [0, 2^31 - 1].
The answer fits in a 32-bit integer.
```


### Picture it

The difficulty is precedence. Reading `3+2*2` left to right, you meet the `+` before you know that a `*` is coming, and the `*` has to happen first.

The way out is to notice that the two kinds of operator behave very differently.

**Multiplication and division are urgent.** When you reach `*`, both of its operands are already known: the number just before it and the number just after. You can do it the moment the second number is complete, and nothing later can change the result.

**Addition and subtraction can wait.** You cannot finish `3 + something` until you know what that something turns out to be, and the something might involve multiplication.

So collect the additions as a pile of pending numbers, and perform the multiplications straight away by reaching back into the pile. Add up the pile at the end.

---

### How to think about it

Keep a stack of numbers that are waiting to be added, the number currently being read, and the operator that came **before** that number.

When a number is complete, deal with it according to that previous operator:

- **`+`** pushes the number onto the stack, waiting.
- **`-`** pushes its negative, which turns every subtraction into an addition and saves a separate case at the end.
- **`*`** pops the last pending number, multiplies, and pushes the result back. The pile shrinks and regrows by one.
- **`/`** does the same with division.

At the end, the answer is simply the sum of the pile.

Two parsing details. Numbers can have several digits, so build them with `num = num * 10 + digit`. And a number is complete either when an operator appears **or** when the string ends, so the final number needs the same treatment, which is easiest to handle by checking for the last character inside the same loop.

As in Reverse Polish Notation, division must cut toward zero, so use `int(a / b)` rather than `//`.

---

### Walking through the example

Take `s = "3+2*2"`, with the pending operator starting as `+`.

1. **`3`** is read. The next character is `+`, so the number is complete. The pending operator is `+`, so push `3`. The pile is `3`. The pending operator becomes `+`.
2. **`2`** is read. The next character is `*`, so the number is complete. The pending operator is `+`, so push `2`. The pile is `3, 2`. The pending operator becomes `*`.
3. **`2`** is read and the string ends, so the number is complete. The pending operator is `*`, so pop the `2` from the pile, multiply by this `2`, and push `4`. The pile is `3, 4`.

The sum of the pile is `7`.

Notice that the `*` reached back and changed a number already on the pile. That reaching back is precedence being handled.

---

### The code

```python
class Solution:
    def calculate(self, s: str) -> int:
        stack = []
        num = 0
        op = "+"       # the operator sitting in front of the number being read

        for i, ch in enumerate(s):
            if ch.isdigit():
                num = num * 10 + int(ch)   # numbers can be several digits long

            # a number is finished at an operator, or at the end of the string
            if (not ch.isdigit() and ch != " ") or i == len(s) - 1:
                if op == "+":
                    stack.append(num)
                elif op == "-":
                    stack.append(-num)
                elif op == "*":
                    stack.append(stack.pop() * num)
                else:
                    stack.append(int(stack.pop() / num))

                op = ch
                num = 0

        return sum(stack)
```

---

### Common mistakes

**Using `//` for the division.** As in the postfix problem, Python's `//` rounds towards minus infinity while this problem truncates towards zero. The difference only shows once a negative number reaches the division, which happens here because a subtracted number is pushed as a negative.

Trace `s = "1-5/2"`. The `-5` is pushed, then the `/` pops it and divides by `2`. With `//` that is `-5 // 2`, which is `-3`, and the total becomes `1 + (-3) = -2`. The correct answer is `-1`, because `-5 / 2` truncated towards zero is `-2`. Write it as `int(stack.pop() / num)`.

**Treating a space as the end of a number.** A space finishes the digits but it is not an operator, so it must not trigger the arithmetic.

Trace `s = "3+5 / 2"` with the `ch != " "` test removed. The space after the `5` flushes the pending `+`, which is harmless, but it also sets the pending operator to `" "` and the pending number to `0`. The `/` then arrives and flushes again, this time with the operator `" "`, which falls through to the division branch and computes `something / 0`. The result is `ZeroDivisionError: division by zero`, not a wrong number. The correct answer is `5`.

**Forgetting the last number.** The arithmetic fires when an operator is met, and there is no operator after the final number.

Trace `s = "1+2"`. The `+` flushes the `1`. The `2` is read into the pending number and then the string simply ends, so nothing ever pushes it. The function returns `1`. The correct answer is `3`. The `i == len(s) - 1` half of the condition is what flushes that final number, which is why the test is an `or` rather than a plain check for an operator.

---

### Time and space complexity

#### Time: $O(n)$

One pass over the string. Each character costs a digit fold, or a push and sometimes a pop. The final sum walks the pile once, and the pile is never longer than the count of numbers in the expression.

#### Space: $O(n)$

The pile of pending additions. An expression made entirely of `+` keeps every number waiting until the end, so it holds one entry per number.

---

### Remember this

Multiplication and division are urgent because both their operands are known the moment the second number ends. Addition and subtraction can wait, so stack them, pushing a negative for subtraction so there is only ever one operation at the end. Multiplication reaches back and rewrites the last pending number, and that reaching back is what precedence means here. $O(n)$ time, $O(n)$ space.
