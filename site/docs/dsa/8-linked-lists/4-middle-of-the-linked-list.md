---
id: 4-middle-of-the-linked-list
title: "876. Middle of the Linked List"
description: "When the fast pointer reaches the end, the slow one is halfway"
sidebar_position: 4
sidebar_class_name: sidebar-easy
---

<span className="badge badge--success margin-bottom--md">Easy</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Linked Lists</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Fast & Slow Pointers</span>

> **Problem Statement:** Return the middle node of a linked list. Where the list has an even number of nodes, return the second of the two middle ones.

---

### Examples

```text
Input:  head = [1,2,3,4,5]
Output: [3,4,5]

Explanation:
  Five nodes, so the middle is the third. The
  answer is the node itself, so everything from
  it onward comes back with it.
```

```text
Input:  head = [1,2,3,4,5,6]
Output: [4,5,6]

Explanation:
  Six nodes, so both the 3 and the 4 are middle
  ones. The question asks for the second, which
  is the 4.
```

```text
Input:  head = [1]
Output: [1]

Explanation:
  A single node is its own middle. The loop never
  runs, and slow is still on the head.
```

The even case asking for the *second* middle is what fixes where the two pointers start, and the first mistake below gets that wrong.

---

### Constraints

```text
The number of nodes is in the range [1, 100].
1 <= Node.val <= 100
```


### Picture it

You cannot ask a linked list how long it is. There is no length to read, and no way to jump to position `n // 2`. The only thing you can do is follow links.

So the obvious plan is two passes: walk once to count the nodes, then walk again half that far.

The pointer trick does it in one. Send two walkers from the head, one moving a node at a time and the other two at a time. The fast one covers twice the ground, so by the time it reaches the end, the slow one has covered exactly half the list, which puts it on the middle node.

---

### How to think about it

Move `slow` one step and `fast` two, for as long as `fast` has two nodes available. When the loop ends, `slow` is the answer.

The loop condition quietly decides which node you get when the list has an even length, and that is exactly what this problem asks about.

With `while fast and fast.next`:

- **Odd length**, say five nodes. Fast lands on the last node, `fast.next` is missing, and slow is on node three, the true middle.
- **Even length**, say four nodes. Fast steps off the end entirely and becomes `None`, and slow is on node three, which is the **second** of the two middles. That is what the problem wants.

If the question had asked for the *first* middle, the fix would be to start `fast` one node ahead, at `head.next`, rather than changing the loop. That variant comes up in Sort List, where the list has to be cut before the middle.

---

### Walking through the example

Take `1 -> 2 -> 3 -> 4 -> 5`.

1. **Start.** Both on node `1`.
2. **Step.** Slow to `2`, fast to `3`.
3. **Step.** Slow to `3`, fast to `5`.
4. **Check.** `fast.next` is missing, so the loop ends.

Slow is on `3`, the middle of five nodes.

Now take `1 -> 2 -> 3 -> 4`. After one step slow is on `2` and fast on `3`. After another, slow is on `3` and fast has stepped past the end to `None`. The loop ends with slow on `3`, the second of the two middles.

---

### The code

```python
class Solution:
    def middleNode(self, head: ListNode) -> ListNode:
        slow = fast = head

        # fast covers two nodes for every one of slow's
        while fast and fast.next:
            slow = slow.next
            fast = fast.next.next

        return slow
```

---

### Common mistakes

**Starting `fast` one node ahead.** Where the two pointers begin decides which of the two middles you land on, and the difference only shows on even-length lists.

Trace `head = [1, 2, 3, 4, 5, 6]`. With `fast` starting on node 2, `slow` finishes on node 3 and the function returns `[3, 4, 5, 6]`. The correct answer is `[4, 5, 6]`. Starting both on the head gives the second middle, which is what this problem wants. The sort-list problem wants the first middle instead, and starts `fast` one ahead on purpose, so the two look almost identical and are not interchangeable.

**Advancing `fast` only one node per pass.** Then both pointers move at the same speed and `slow` never falls behind.

Trace `head = [1, 2, 3, 4, 5]`. Both pointers walk together to the end and the function returns `[5]`. The correct answer is `[3, 4, 5]`. The whole mechanism is one pointer covering two nodes for every one of the other's, so that when the fast one reaches the end the slow one is at the halfway mark.

**Guarding on `fast.next` instead of `fast`.** The two look similar and stop in different places.

Trace `head = [1, 2, 3, 4]`. With `while fast.next and fast.next.next`, the loop stops one pass early and returns `[2, 3, 4]`. The correct answer is `[3, 4]`. The same condition also raises `AttributeError: 'NoneType' object has no attribute 'next'` on an empty list, where `while fast and fast.next` simply does not run.

---

### Time and space complexity

#### Time: $O(n)$

The fast pointer reaches the end in about `n / 2` steps, and each step does a constant amount of work. Counting the length first and then walking half of it is also $O(n)$, but it reads the list twice.

#### Space: $O(1)$

Two references.

---

### Remember this

Two walkers, one at double speed: when the fast one runs out of list, the slow one is at the middle. With `while fast and fast.next`, an even-length list leaves you on the **second** middle, which is what this problem wants. To land on the first middle instead, start the fast pointer at `head.next`. $O(n)$ time, $O(1)$ space.
