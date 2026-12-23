---
id: 5-intersection-of-two-linked-lists
title: "160. Intersection of Two Linked Lists"
description: "Let each pointer walk both lists, so they travel the same distance"
sidebar_position: 5
sidebar_class_name: sidebar-easy
---

<span className="badge badge--success margin-bottom--md">Easy</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Linked Lists</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Two Pointers</span>

> **Problem Statement:** Two linked lists may join at some node and share every node after it. Return that first shared node, or `null` if they never join. Use $O(1)$ extra space and do not modify either list.

---

### Examples

```text
Input:
  listA = [4,1] + [8,4,5]
  listB = [5,6,1] + [8,4,5]
Output: the node holding 8

Explanation:
  They join at the 8 and share the rest. Note
  that a 4 and a 1 appear on both sides before
  the junction, so equal values prove nothing.
```

```text
Input:
  listA = [1,9,1] + [2,4]
  listB = [3] + [2,4]
Output: the node holding 2

Explanation:
  The run-ups are 3 and 1 nodes long. Lengths
  differing is the normal case, and is what the
  two walks have to cancel out.
```

```text
Input:  listA = [2,6,4], listB = [1,5]
Output: null

Explanation:
  No shared node at all. Both walks have to end
  together on nothing, which is how the loop
  terminates.
```

The last example is the one that decides whether the loop ever stops, and it is the second mistake below.

---

### Constraints

```text
1 <= m, n <= 3 * 10^4
1 <= Node.val <= 10^5
The lists either share a suffix or share
nothing at all.
```


### Picture it

Two roads that merge into one:

```text
4 -> 1 ->
          8 -> 4 -> 5
5 -> 6 -> 1 ->
```

If the two approaches were the same length, you could just walk both at once and watch for the step where the pointers land on the same node. The trouble is that they are usually different lengths, so the walkers arrive at the junction out of step.

Here is the fix, and it is lovely. When a walker reaches the end of its own road, send it back to the **start of the other road**.

Now both walkers cover exactly the same total distance: the length of road A, plus the length of road B. Whatever the individual lengths, those two totals are identical, so the walkers fall into step and arrive at the junction at the same moment.

---

### How to think about it

Start one pointer at each head. Each step, move both forward. When a pointer falls off the end, restart it at the other list's head instead.

Stop when the two pointers are on the same node, and that node is the junction.

The elegant part is the no-intersection case. If the lists never join, both walkers finish their two roads at exactly the same time and become `None` together. Since `None` equals `None`, the loop ends and returns `None`, which is the correct answer. No special check is needed.

The switch has to happen exactly once per pointer. Checking "is this pointer `None`" and redirecting rather than advancing is what gives each walker precisely one pass over each list.

The alternative is to measure both lists, advance the longer one by the difference, then walk together. It works and is easy to justify, but it is three passes and more code for the same $O(1)$ memory.

---

### Walking through the example

List A is `4 -> 1 -> 8 -> 4 -> 5`, five nodes. List B is `5 -> 6 -> 1 -> 8 -> 4 -> 5`, six nodes. They join at `8`.

Pointer A walks its own five nodes, then starts on B. Pointer B walks its own six, then starts on A.

- After **five** steps, pointer A has finished list A and switches to B's head. Pointer B is two nodes into the shared tail.
- After **eleven** steps in total, pointer A has walked `5 + 6` nodes and pointer B has walked `6 + 5`. Both have travelled the same distance, and both are standing on the junction node `8`.

---

### The code

```python
class Solution:
    def getIntersectionNode(self, headA: ListNode, headB: ListNode) -> ListNode:
        a, b = headA, headB

        # each pointer walks its own list, then the other one
        while a is not b:
            a = a.next if a else headB
            b = b.next if b else headA

        return a   # the junction, or None if the lists never join
```

---

### Common mistakes

**Matching on value rather than identity.** The question asks for a shared *node*, and the same number can easily appear in both run-ups.

Trace `listA = [4,1] + [8,4,5]` and `listB = [5,6,1] + [8,4,5]`. Comparing values finds the `4` at the front of list A against the `4` in the shared tail and reports that as the junction. The correct answer is the `8`. Two nodes are the same node only when `is` says so.

**Switching lists on `a.next` instead of `a`.** The `None` at the end of each list is a step that both walks must take, because it is what makes the two paths the same total length.

Trace `listA = [1]` and `listB = [2]`, which never join. Switching one node early means pointer `a` covers `1` then `2` then `1` for ever, and `b` covers `2` then `1` then `2`, and they are never equal at the same moment. The loop does not terminate: it was still running after 2000 steps. The correct answer is `null`. Written as `a = a.next if a else headB`, both walks pass through `None`, and if the lists never join they arrive there together and the loop ends with `a` as `None`.

**Walking both lists in step without switching.** This works only when the two run-ups happen to be the same length.

Trace the first example again, where list A is five nodes and list B is six. Walking in lockstep, the pointers reach the junction one step apart and are never on it together, so the function returns `null`. The correct answer is the `8`. Switching to the other list after finishing your own is what makes both pointers travel `m + n` nodes, so they arrive in step.

---

### Time and space complexity

#### Time: $O(m + n)$

Each pointer walks at most one full pass of each list before they meet or both hit the end together.

#### Space: $O(1)$

Two references. The other common approach, putting every node of one list into a set and then walking the other list to find a hit, is also $O(m + n)$ in time but costs $O(m)$ memory.

---

### Remember this

Different approach lengths are the only obstacle, so remove them: when a pointer finishes its list, send it to the head of the other one. Both then cover the same total distance and reach the junction together. If the lists never join, both become `None` at the same step and the loop ends on its own. $O(m + n)$ time, $O(1)$ space.
