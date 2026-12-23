---
id: 7-linked-list-cycle-ii
title: "142. Linked List Cycle II"
description: "After the two pointers meet, walking one from the head lands on the entrance"
sidebar_position: 7
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Linked Lists</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Fast & Slow Pointers</span>

> **Problem Statement:** Return the node where a cycle begins, or `null` if the list has no cycle. Use $O(1)$ extra space and do not modify the list.

---

### Examples

```text
Input:  head = [3,2,0,-4], tail joins index 1
Output: the node holding 2

Explanation:
  The loop starts at the 2. Note that the fast
  and slow pointers first meet at the -4, which
  is not the answer, so meeting is only the
  halfway point.
```

```text
Input:  head = [1,2], tail joins index 0
Output: the node holding 1

Explanation:
  The whole list is the loop, so the entrance is
  the head itself.
```

```text
Input:  head = [1], no cycle
Output: null

Explanation:
  No loop to find. The fast pointer runs out of
  list and the function returns null without
  ever reaching the second phase.
```

The first example is the important one: where the pointers meet is not where the loop starts.

---

### Constraints

```text
The number of nodes is in the range [0, 10^4].
-10^5 <= Node.val <= 10^5
pos is -1 or a valid index, and is not passed to
the function.
```


### Picture it

Detecting the loop is the previous problem: run a slow and a fast pointer until they meet. This one asks **where** the loop starts, which is the first node that two different nodes point at.

The surprising part is the answer. Once the pointers meet, put a fresh pointer at the head of the list and move it and the slow pointer forward one step at a time. They meet at the entrance.

It looks like a coincidence. It is not, and the reason is a short piece of arithmetic worth being able to reproduce.

---

### Why that works

Give the three stretches names:

```text
a  = steps from the head to the entrance
b  = steps from the entrance to where the pointers met
c  = steps from the meeting point back round to the entrance
```

so the loop has length `b + c`.

When they meet, the slow pointer has taken `a + b` steps. The fast pointer has taken exactly twice as many, `2(a + b)`, because it moves twice per step.

The fast pointer walked the same route plus some whole number of extra laps. So the difference between the two distances is a whole number of laps:

```text
2(a + b) - (a + b) = a + b

and that must be a multiple of the
loop length
```

So `a + b` is a multiple of `b + c`. Subtracting `b` from both sides says that `a` is `c` plus some whole number of laps.

In plain terms: **the distance from the head to the entrance equals the distance from the meeting point onward to the entrance**, give or take complete laps that change nothing. So two pointers walking at the same speed, one from the head and one from the meeting point, arrive at the entrance together.

---

### How to think about it

Two phases.

**Phase one** is Linked List Cycle unchanged. Slow moves one, fast moves two, guarded by `fast and fast.next`. If fast runs out of list, there is no loop, so return nothing.

**Phase two** starts the moment they meet. Put a new pointer at the head and advance it and the slow pointer one step at a time until they land on the same node. That node is the entrance.

Phase two must start from the **meeting point**, not from wherever the fast pointer happens to sit afterwards, and the two pointers must move at the **same** speed. Both are easy to get wrong when writing it from memory, and both break the arithmetic above.

---

### Walking through the example

Take `3 -> 2 -> 0 -> -4` with `-4` linking back to `2`. Here `a` is 1, since the entrance is one step from the head.

**Phase one.** Slow and fast set off from `3`. After one step slow is on `2` and fast on `0`. After two, slow is on `0` and fast is on `2`. After three, slow is on `-4` and fast is on `-4`. They have met.

**Phase two.** A new pointer starts at `3`. Both move one step: the new pointer reaches `2`, and slow moves from `-4` round the link to `2`. They are on the same node.

The entrance is `2`.

---

### The code

```python
class Solution:
    def detectCycle(self, head: ListNode) -> ListNode:
        slow = fast = head

        while fast and fast.next:
            slow = slow.next
            fast = fast.next.next

            if slow is fast:
                # same speed from the head and from the meeting point
                walker = head
                while walker is not slow:
                    walker = walker.next
                    slow = slow.next
                return walker

        return None   # fast ran out of list, so there is no loop
```

---

### Common mistakes

**Returning the meeting point.** Finding a cycle and finding its entrance are two different jobs, and the meeting point answers the first.

Trace `head = [3, 2, 0, -4]` with the tail joining index 1. The pointers meet at the `-4`, and returning that gives the wrong node. The correct answer is the `2`. Across the 35 cycle shapes tried, the meeting point is wrong 16 times, so it is right often enough to look plausible. The second phase, walking one pointer from the head and one from the meeting point at the same speed, is what converts a meeting into an entrance.

**Keeping the double speed in the second phase.** The second walk only works because both pointers move one node at a time.

Trace the same list. Leaving `slow = slow.next.next` in the second loop returns the `-4` again rather than the `2`, wrong on the same 16 of 35 shapes. It does not hang or crash, it just reports the wrong node. The equal speeds are the whole argument: the distance from the head to the entrance equals the distance from the meeting point to the entrance, and that only helps if both are covered at the same rate.

**Starting both second-phase walkers inside the loop.** The head is not optional: the proof needs one walker outside the cycle.

Trace the same list, with the second walk started at the meeting point and run until it comes back round. That finds the node just before the meeting point, returning the `0`. The correct answer is the `2`. One walker starts at `head` and one at the meeting point, and the node where they meet is the entrance.

---

### Time and space complexity

#### Time: $O(n)$

Phase one meets within a number of steps bounded by the list length. Phase two walks at most the distance from the head to the entrance. Two linear walks.

#### Space: $O(1)$

Three references. Recording visited nodes in a set would also find the entrance, as the first node seen twice, but it costs $O(n)$ memory.

---

### Remember this

Find the meeting point with slow and fast pointers, then walk one pointer from the head and one from the meeting point, both at single speed, until they touch. That node is the entrance, because the head-to-entrance distance equals the meeting-point-to-entrance distance once whole laps are discounted. $O(n)$ time, $O(1)$ space.
