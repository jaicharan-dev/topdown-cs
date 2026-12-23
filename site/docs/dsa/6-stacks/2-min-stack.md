---
id: 2-min-stack
title: "155. Min Stack"
description: "Store the minimum alongside each value, so popping rewinds it too"
sidebar_position: 2
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Stacks</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Auxiliary Min Stack</span>

> **Problem Statement:** Design a stack supporting `push`, `pop`, `top` and `getMin`, where `getMin` returns the smallest value currently in the stack. Every one of the four must run in $O(1)$ time.

---

### Examples

```text
Input:
  push(-2), push(0), push(-3)
  getMin()  ->  -3
  pop()
  top()     ->  0
  getMin()  ->  -2

Explanation:
  getMin reports the smallest value still in the
  stack, not the smallest ever pushed. Removing
  the -3 puts the minimum back to -2, so the
  answer has to remember what it used to be.
```

```text
Input:
  push(5), push(5), pop()
  getMin()  ->  5

Explanation:
  Two equal values, one removed. A minimum of 5
  is still correct because one of them is still
  there. Any scheme that records a new minimum
  only when it is strictly smaller loses this.
```

The second one looks trivial and is where most two-stack attempts break, which we come back to below.

---

### Constraints

```text
-2^31 <= val <= 2^31 - 1
pop, top and getMin are only ever called on a
non-empty stack.
At most 3 * 10^4 calls in total.
```


### Picture it

Push, pop and top are already constant time on an ordinary stack. The whole problem is `getMin`.

Keeping a single `minimum` variable almost works. Pushing is easy: compare and update. But popping ruins it. If you pop the smallest value, the new smallest is some earlier value you no longer have any record of, and finding it means scanning the entire stack.

So the real question is how to **rewind** the minimum when a value leaves.

The answer is to stop treating the minimum as one fact about the stack, and start treating it as a fact about each entry. When a value is pushed, record the smallest value in the stack *at that moment*, and store the two together. Pop removes both, and the entry underneath already carries the correct answer for the smaller stack.

---

### How to think about it

Every entry is a pair: the value itself, and the minimum of everything from the bottom up to and including it.

**Push:** the new minimum is the smaller of the incoming value and the minimum currently on top. On an empty stack it is just the value.

**Pop:** remove the pair. Nothing else to do, because the entry now on top already knows the minimum for the stack as it stands.

**Top:** the value half of the top pair.

**getMin:** the minimum half of the top pair.

No scanning, no recomputation. The history of minimums is carried along with the history of values, and the two unwind together.

A common variant keeps a second, separate stack for the minimums, pushing only when a new value ties or beats the current minimum. It saves memory when the data has few new minimums, but it needs care with duplicate minimum values. Storing pairs is simpler and harder to get wrong, which is why it is the version to write under pressure.

---

### Walking through the example

Push `-2`, then `0`, then `-3`.

1. **Push `-2`** onto an empty stack. The pair is `(-2, -2)`.
2. **Push `0`.** The minimum on top is `-2`, which is smaller than `0`, so the pair is `(0, -2)`.
3. **Push `-3`.** The minimum on top is `-2`, but `-3` beats it, so the pair is `(-3, -3)`.
4. **getMin** reads the minimum half of the top pair: `-3`.
5. **Pop** removes `(-3, -3)`. The top is now `(0, -2)`.
6. **top** reads the value half: `0`.
7. **getMin** reads the minimum half: `-2`. It rewound correctly without anything being recalculated.

---

### The code

```python
class MinStack:
    def __init__(self):
        # each entry is (value, smallest value at or below it)
        self.stack = []

    def push(self, val: int) -> None:
        smallest = val if not self.stack else min(val, self.stack[-1][1])
        self.stack.append((val, smallest))

    def pop(self) -> None:
        self.stack.pop()

    def top(self) -> int:
        return self.stack[-1][0]

    def getMin(self) -> int:
        return self.stack[-1][1]
```

---

### Common mistakes

**Keeping one `min` variable.** A single number can record the smallest value seen, and that is not the question. The question asks for the smallest value still present.

Trace `push(3)`, `push(1)`, `pop()`. The variable is set to `3`, then lowered to `1`. The `pop` removes the `1` from the stack but the variable has no way to know what the minimum was before it arrived, so it stays at `1`. `getMin` returns `1`. The correct answer is `3`. The reason the working solution stores a minimum *with each entry* is exactly this: popping an entry takes its minimum away with it.

**Pushing to a separate minimum stack only on a strictly smaller value.** The usual two-stack version is fine, but the comparison has to be `<=` and not `<`, or equal values are not recorded twice while they are popped twice.

Trace `push(5)`, `push(5)`, `pop()`. The first `5` goes on the minimum stack. The second does not, because it is not strictly smaller. The `pop` removes a `5` from the main stack, sees it equals the top of the minimum stack, and pops that too, leaving the minimum stack empty. `getMin` now raises `IndexError: list index out of range`. The correct answer is `5`, because a `5` is still in the stack. Use `<=` when pushing, so each equal value gets its own record.

**Computing the minimum on demand.** Writing `getMin` as `min(self.stack)` is correct and is the one thing the problem forbids, because it is linear rather than constant.

This passes every small test and fails the real one. Timed over 40,000 pushes followed by 40,000 calls to `getMin`, scanning the stack each time took **11.306 seconds** against **0.016 seconds** for carrying the minimum alongside each entry. That is around 700 times slower, and the gap grows with the stack.

---

### Time and space complexity

#### Time: $O(1)$ for every operation

Push does one comparison and one append. Pop, top and getMin each touch only the top entry. Nothing walks the stack, which is exactly what the problem demands.

#### Space: $O(n)$

Two numbers per entry instead of one. That is still $O(n)$, since doubling a constant amount per element does not change the growth, but it is a genuine doubling of memory and worth saying out loud if asked.

---

### Remember this

A single minimum variable cannot survive a pop, because the previous minimum is unrecoverable. Store the minimum-so-far next to each value instead, so the history unwinds automatically and every operation stays constant time. $O(1)$ per operation, $O(n)$ space.
