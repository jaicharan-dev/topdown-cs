---
id: 11-perfect-squares
title: "279. Perfect Squares"
description: "Coin Change where the coins are the square numbers"
sidebar_position: 11
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">1D Dynamic Programming</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Unbounded Knapsack</span>

> **Problem Statement:** Given a number `n`, return the fewest perfect squares that add up to it.

---

### Examples

```text
Input:  n = 12
Output: 3

Explanation:
  4 + 4 + 4. Taking 9 first leaves 3, which needs
  three 1s, for four squares in all.
```

```text
Input:  n = 13
Output: 2

Explanation:
  4 + 9.
```

```text
Input:  n = 1
Output: 1

Explanation:
  1 is itself a perfect square.
```

The first example rules out taking the largest square first.

---

### Constraints

```text
1 <= n <= 10^4
```


### Picture it

This is **Coin Change** with the denominations handed to you by arithmetic rather than by the input. The coins are `1, 4, 9, 16, 25` and so on, every square up to `n`, and each may be used as often as you like.

So the same reasoning applies. To build `n`, one square has to be the last one added. If it is `9`, the rest makes `n - 9`, and you want that rest to use as few squares as possible, which is the same question on a smaller number.

```text
best(n) = 1 + the smallest
          best(n - square) over
          every square that fits
```

Recognising the restatement is most of the work here. Once it is Coin Change, the implementation is already known.

Note that greed fails just as it did there. For `12`, taking the largest square first gives `9 + 1 + 1 + 1`, four squares, while `4 + 4 + 4` is three.

---

### How to think about it

Build an array of best counts from `0` up to `n`.

**Zero needs no squares.** Every other entry starts as unreachable, though here nothing actually is: every number can be made from `1`s, so the answer always exists and no `-1` case is needed. That is the one simplification over Coin Change.

For each value, try every square up to it and keep the smallest result.

Generating the squares as you go, with an inner loop over `i` while `i * i` is at most the value, avoids building a list first and makes the bound obvious: there are about the square root of `n` squares to try.

**The number-theory shortcut** is worth knowing because interviewers enjoy it. Lagrange's four-square theorem says every positive integer is the sum of at most four squares, and there are simple tests for whether the answer is `1`, `2` or `4`, leaving `3` otherwise. That gives an $O(\sqrt{n})$ solution. It is a fine thing to mention; the dynamic programming version is the one to write, since it generalises and does not depend on recalling a theorem.

---

### Walking through the example

Take `n = 12`.

1. **Value 1.** Only `1` fits, giving `1 + best(0) = 1`.
2. **Value 4.** The square `4` gives `1 + best(0) = 1`, beating four `1`s.
3. **Value 8.** The square `4` gives `1 + best(4) = 2`, which is `4 + 4`.
4. **Value 9.** The square `9` gives `1`.
5. **Value 12.** The square `1` gives `1 + best(11)`; the square `4` gives `1 + best(8) = 3`; the square `9` gives `1 + best(3) = 4`, since `3` needs three `1`s. The best is `3`.

The answer is `3`, from `4 + 4 + 4`.

Step 5 shows the greedy failure plainly: starting from the largest square, `9`, leads to four, while `4` leads to three.

---

### The code

```python
class Solution:
    def numSquares(self, n: int) -> int:
        best = [0] * (n + 1)

        for value in range(1, n + 1):
            fewest = value          # the worst case is that many 1s
            i = 1

            while i * i <= value:
                # this square last, plus the best way to make the rest
                fewest = min(fewest, 1 + best[value - i * i])
                i += 1

            best[value] = fewest

        return best[n]
```

Seeding `fewest` with `value` itself is a tidy touch: it is the count of using nothing but `1`s, which is always achievable, so no unreachable marker is needed.

---

### Common mistakes

**Taking the largest square that fits, repeatedly.** Greedy is wrong here, and the first example shows it.

Trace `n = 12`. Taking 9 leaves 3, which needs `1 + 1 + 1`, so the answer is `4`. The correct answer is `3`, which is `4 + 4 + 4`. On `n = 43` greedy gives `5` against a correct `3`, and on `n = 48` also `5` against `3`. Note that `n = 13` gives `2` either way, so one example is not enough to reject it.

**Starting `fewest` at zero rather than at `value`.** `min` can only go down from where it starts.

Trace `n = 12`. With `fewest = 0` the answer is `0`, and every other `n` gives `0` as well. The correct answers are `3` and so on. The starting value has to be a real upper bound, and `value` is one: any number can be written as that many 1s.

**Testing `i * i < value` instead of `<=`.** A perfect square can then never be itself.

Trace `n = 4`. With the strict test the loop never considers `2 * 2`, so the answer is `4`, meaning four 1s. The correct answer is `1`. On `n = 9` it gives `3`, on `n = 16` it gives `5`, and on `n = 12` it gives `4` against a correct `3`. Every perfect square is wrong, and so is every number whose best decomposition uses one of them.

---

### Time and space complexity

#### Time: $O(n \sqrt{n})$

Every value from `1` to `n` is tried against roughly the square root of `n` squares.

#### Space: $O(n)$

The array of best counts.

---

### Remember this

This is Coin Change with the squares as denominations, and greed fails here for the same reason: `12` is `4 + 4 + 4`, not `9 + 1 + 1 + 1`. Build upward, trying every square as the last one added. No unreachable case exists, since `1` is a square, so seeding each value with its own count of `1`s is enough. $O(n \sqrt{n})$ time.
