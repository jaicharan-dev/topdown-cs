---
id: 9-add-two-numbers
title: "2. Add Two Numbers"
description: "The digits are already reversed, which is exactly the order you add in"
sidebar_position: 9
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Linked Lists</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Math Simulation</span>

> **Problem Statement:** Two non-negative numbers are given as linked lists with their digits stored in reverse order, least significant first. Return their sum in the same form.

---

### Examples

```text
Input:  l1 = [2,4,3], l2 = [5,6,4]
Output: [7,0,8]

Explanation:
  Reversed, these are 342 and 465, which sum to
  807, written back as [7,0,8]. The reversal is
  convenient: addition starts at the least
  significant digit, which is the head.
```

```text
Input:  l1 = [0], l2 = [0]
Output: [0]

Explanation:
  Zero plus zero. The loop still has to run once
  so that a digit comes out at all.
```

```text
Input:  l1 = [9,9,9,9,9,9,9]
        l2 = [9,9,9,9]
Output: [8,9,9,9,0,0,0,1]

Explanation:
  Different lengths and a carry that survives
  past the end of both lists. The answer is one
  digit longer than either input.
```

The last example has both awkward cases at once: unequal lengths, and a carry with nowhere left to go.

---

### Constraints

```text
Each list has between 1 and 100 nodes.
0 <= Node.val <= 9
Neither number has a leading zero, except the
number 0 itself.
```


### Picture it

The reversed storage looks like an obstacle and is actually a gift.

Adding numbers on paper starts at the units column, on the right, and carries leftward. These lists put the units digit **first**, so walking them from the head is already walking from the units column. No reversing, no counting, no alignment.

```text
  3 4 2        (the list 2 -> 4 -> 3 is the number 342)
+ 4 6 5
-------
  8 0 7        so the answer list is 7 -> 0 -> 8
```

So this is column addition, one node at a time, carrying as you go.

---

### How to think about it

At each step, add up to three things: the digit from the first list if it still has one, the digit from the second if it does, and the carry from the previous column.

That total is at most `9 + 9 + 1 = 19`, so the digit to store is the total modulo ten and the new carry is the total divided by ten, which is always `0` or `1`. In Python, `divmod` gives both at once.

Build the answer with a dummy node and a tail, as in Merge Two Sorted Lists, so there is no special case for the first digit.

Two conditions in the loop deserve attention, and they are where most bugs live.

**The lists can be different lengths.** Test each list separately before reading from it, rather than requiring both.

**The carry can outlive both lists.** Adding `5 -> 5` gives `0 -> 1`, so the loop has to keep going while there is a carry left, even after both lists are exhausted. Writing the condition as "while either list has a digit **or** a carry is pending" handles the final carry inside the normal loop instead of as an afterthought.

---

### Walking through the example

Take `l1 = 2 -> 4 -> 3` and `l2 = 5 -> 6 -> 4`, which are `342` and `465`.

1. **Units:** `2 + 5 + 0 = 7`. Store `7`, carry `0`.
2. **Tens:** `4 + 6 + 0 = 10`. Store `0`, carry `1`.
3. **Hundreds:** `3 + 4 + 1 = 8`. Store `8`, carry `0`.

Both lists are empty and the carry is zero, so the loop ends. The answer is `7 -> 0 -> 8`, which reads as `807`, and `342 + 465` is indeed `807`.

---

### The code

```python
class Solution:
    def addTwoNumbers(self, l1: ListNode, l2: ListNode) -> ListNode:
        dummy = ListNode()
        tail = dummy
        carry = 0

        # keep going while either list has digits, or a carry is still pending
        while l1 or l2 or carry:
            total = carry

            if l1:
                total += l1.val
                l1 = l1.next
            if l2:
                total += l2.val
                l2 = l2.next

            carry, digit = divmod(total, 10)

            tail.next = ListNode(digit)
            tail = tail.next

        return dummy.next
```

---

### Common mistakes

**Stopping as soon as both lists run out.** A carry out of the final column needs a digit of its own, and no input node corresponds to it.

Trace `l1 = [9, 9]`, `l2 = [1]`. That is `99 + 1 = 100`. The loop produces `0` and `0`, then both lists are empty and it exits with a carry of `1` still pending, returning `[0, 0]`. The correct answer is `[0, 0, 1]`. The condition is `while l1 or l2 or carry`, and the carry is what keeps the loop alive for one more pass.

**Storing the running total instead of the digit.** Each node holds one digit, so the total has to be split into what stays and what moves on.

Trace `l1 = [5]`, `l2 = [5]`. With `carry = total // 10` but the node built from `total`, the first node holds `10` and the carry then produces another node, giving `[10, 1]`. The correct answer is `[0, 1]`. `divmod(total, 10)` returns both halves at once, so neither can be forgotten.

**Converting both lists to integers, adding, and converting back.** This works in Python and is worth understanding rather than just avoiding.

Measured on two 120-digit inputs it returns exactly the same 121 digits as the digit-by-digit version, because Python integers have no size limit. In C++ or Java a 120-digit value overflows a 64-bit integer long before that, which is why the problem hands you the digits as a list in the first place. Writing the loop is the point of the exercise, and in an interview it is the answer that shows you understood why the input has this shape.

---

### Time and space complexity

#### Time: $O(\max(m, n))$

One pass, running as long as the longer list, plus at most one extra step for a final carry. Each step is a couple of additions and one new node.

#### Space: $O(\max(m, n))$

The answer list, which is the output rather than working memory. Beyond it, only the carry and a few references are kept, so no scratch space grows with the input.

---

### Remember this

Digits stored smallest-first means walking from the head is walking from the units column, so this is column addition with no preparation. Use `divmod(total, 10)` for the digit and the carry, build with a dummy and a tail, test each list separately since they may differ in length, and keep looping while a carry is pending so the final one is not dropped. $O(\max(m, n))$ time.
