---
id: 3-evaluate-reverse-polish-notation
title: "150. Evaluate Reverse Polish Notation"
description: "Numbers wait on a stack, and an operator takes the two most recent"
sidebar_position: 3
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Stacks</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Operand Stack</span>

> **Problem Statement:** Evaluate the arithmetic expression in `tokens`, written in postfix form so that each operator comes after the two values it applies to. Division truncates towards zero, and the answer always fits in a 32-bit integer.

---

### Examples

```text
Input:  tokens = ["2","1","+","3","*"]
Output: 9

Explanation:
  The + applies to the 2 and the 1 before it,
  giving 3. The * then applies to that 3 and the
  3 that follows, giving 9. Written the usual
  way round this is (2 + 1) * 3.
```

```text
Input:  tokens = ["4","13","5","/","+"]
Output: 6

Explanation:
  The / applies to 13 and 5, giving 2 once the
  remainder is thrown away. The + then adds that
  to the 4, so this is 4 + (13 / 5).
```

```text
Input:  tokens = ["-7","2","/"]
Output: -3

Explanation:
  -7 divided by 2 is -3.5, and cutting towards
  zero gives -3. Rounding down would give -4,
  which is a different answer and the one
  Python's // operator produces.
```

The last one is the single most common way to fail this problem, and we come back to it below.

---

### Constraints

```text
1 <= tokens.length <= 10^4
Each token is an operator, or an integer in the
range [-200, 200].
The expression is always a valid postfix one.
```


### Picture it

Postfix writing exists to remove brackets and precedence entirely. `2 1 +` means "add those two", and `3 *` then means "multiply the result by three". There is never any question about what happens first, because the order is written into the arrangement.

That makes evaluating it almost mechanical. Numbers have to wait around until an operator calls for them, and the operator always wants the two most recent ones. Waiting values with the most recent needed first is a stack.

So: push numbers as you meet them. On an operator, pop two, combine them, push the result back. When the tokens run out, the single value left on the stack is the answer.

---

### How to think about it

The mechanics are straightforward, and there are exactly two details that catch people.

**The operands come back in reverse.** The first value you pop is the one that was pushed most recently, which is the **right** operand. The second pop is the left. For addition and multiplication it makes no difference, but for subtraction and division it is the whole answer. Getting this backwards turns `5 1 -` into `-4` instead of `4`.

**Division has to cut toward zero.** In Python, `//` rounds toward negative infinity, so `-7 // 2` gives `-4` when the problem wants `-3`. Dividing normally and converting with `int` does the right thing, because that conversion discards the fractional part rather than rounding down.

A valid postfix expression always leaves exactly one value behind, so there is no need to check anything at the end.

---

### Walking through the example

Take `tokens = ["2", "1", "+", "3", "*"]`.

1. **`2`** is a number, so push it. The stack is `2`.
2. **`1`** is a number, so push it. The stack is `2, 1`.
3. **`+`** pops `1` as the right operand and `2` as the left. The sum `3` goes back on. The stack is `3`.
4. **`3`** is a number, so push it. The stack is `3, 3`.
5. **`*`** pops `3` and `3`, multiplies to `9`, and pushes it back.

One value is left, so the answer is `9`.

---

### The code

```python
class Solution:
    def evalRPN(self, tokens: list[str]) -> int:
        stack = []

        for token in tokens:
            if token not in ("+", "-", "*", "/"):
                stack.append(int(token))
                continue

            right = stack.pop()
            left = stack.pop()   # popped second, so this is the left operand

            if token == "+":
                stack.append(left + right)
            elif token == "-":
                stack.append(left - right)
            elif token == "*":
                stack.append(left * right)
            else:
                # // rounds toward minus infinity; this cuts toward zero
                stack.append(int(left / right))

        return stack[0]
```

The check is "is this token **not** an operator" rather than "does it look like a number", because negative values arrive as tokens like `"-4"`, and testing for digits would misread the minus sign.

---

### Common mistakes

**Popping the operands the wrong way round.** The second value popped is the left operand, because it went on the stack first. For `+` and `*` that makes no difference. For `-` and `/` it is the entire answer.

Trace `tokens = ["4", "13", "-"]`. The stack holds `4` and then `13`. Popping once gives `13`, popping again gives `4`, so the left operand is `4` and the answer is `4 - 13`, which is `-9`. Treating the first pop as the left operand computes `13 - 4` and returns `9`. The correct answer is `-9`.

**Using `//` for the division.** Python's `//` rounds towards minus infinity. This problem asks for truncation towards zero. The two agree on every positive pair and part company on negatives, which is why this passes the worked examples and fails the submission.

Trace `tokens = ["-7", "2", "/"]`. With `//` the result is `-7 // 2`, which is `-4`. The correct answer is `-3`. Writing `int(left / right)` cuts towards zero instead, because `int()` on a float discards the fraction rather than rounding it.

**Using `token.isdigit()` to decide whether a token is a number.** A negative number is a legal token here, and `isdigit` says no to it because of the minus sign.

Trace `tokens = ["-11", "2", "+"]`. The first token `"-11"` fails the `isdigit` test, so it is treated as an operator. The code tries to pop two operands from an empty stack and raises `IndexError: pop from empty list`. The correct answer is `-9`. Test against the four operators instead, and treat anything else as a number.

---

### Time and space complexity

#### Time: $O(n)$

Every token is handled once. A number costs a push, an operator costs two pops, one arithmetic operation and a push. All constant.

#### Space: $O(n)$

The stack. An expression that lists many numbers before any operator, which is perfectly legal, holds all of them at once.

---

### Remember this

Push numbers, and on an operator pop two and push the result. The first pop is the **right** operand, which only matters for subtraction and division, and that is exactly where it is easy to get wrong. Use `int(left / right)` rather than `//`, because the problem wants division cut toward zero. $O(n)$ time, $O(n)$ space.
