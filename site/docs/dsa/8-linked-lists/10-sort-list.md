---
id: 10-sort-list
title: "148. Sort List"
description: "Merge sort, because splitting and merging a list costs no extra memory"
sidebar_position: 10
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Linked Lists</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Merge Sort</span>

> **Problem Statement:** Sort a linked list in ascending order and return its head. Aim for $O(n \log n)$ time and $O(1)$ extra space beyond the recursion.

---

### Examples

```text
Input:  head = [4,2,1,3]
Output: [1,2,3,4]

Explanation:
  Merge sort on a list: split in half, sort each
  half, then merge. Splitting a list is cheap
  because only one pointer has to be cleared.
```

```text
Input:  head = [-1,5,3,4,0]
Output: [-1,0,3,4,5]

Explanation:
  Odd length and negative values. The split puts
  two nodes on one side and three on the other,
  which is fine.
```

```text
Input:  head = []
Output: []

Explanation:
  Empty input. The base case has to accept both
  zero and one node, or the recursion has
  nothing to stop it.
```

All three mistakes below end the same way, with recursion that never bottoms out, and each has a different cause.

---

### Constraints

```text
The number of nodes is in the range [0, 5 * 10^4].
-10^5 <= Node.val <= 10^5
```


### Picture it

Most fast sorting algorithms assume you can jump straight to any position. Quicksort picks a pivot and partitions around it; heapsort reaches for element `2i + 1`. A linked list offers none of that, so those approaches lose their advantage immediately.

Merge sort is the exception, and on a linked list it is actually **better** than on an array. Sorting an array by merging needs a scratch array to merge into. A linked list needs nothing: merging two sorted lists is just rewiring arrows, which you already know how to do.

So: split the list in half, sort each half, merge the two sorted halves.

---

### How to think about it

Three parts, and two of them are previous problems.

**Split.** Find the middle with the fast and slow pointers, then **cut the list in two** by setting the node before the middle to point at nothing. Without that cut, both halves still run to the end of the original list and the recursion never shrinks.

To land just *before* the middle, start the fast pointer at `head.next` instead of `head`. That shift matters: with a two-node list, starting both at the head leaves the slow pointer on the first node and the cut produces an empty half, so the recursion calls itself on the same list forever.

**Sort each half** by calling the same function. The recursion bottoms out on a list of zero or one nodes, which is already sorted.

**Merge** the two sorted halves, which is exactly Merge Two Sorted Lists: dummy node, take the smaller head each time, attach the leftover tail in one move.

---

### Walking through the example

Take `4 -> 2 -> 1 -> 3`.

1. **Split** into `4 -> 2` and `1 -> 3`.
2. **Sort `4 -> 2`.** Split again into `4` and `2`, both single nodes and so already sorted. Merge them into `2 -> 4`.
3. **Sort `1 -> 3`.** Split into `1` and `3`, merge into `1 -> 3`.
4. **Merge `2 -> 4` with `1 -> 3`.** Take `1`, then `2`, then `3`, then `4`.

The result is `1 -> 2 -> 3 -> 4`.

---

### The code

```python
class Solution:
    def sortList(self, head: ListNode) -> ListNode:
        if not head or not head.next:
            return head   # zero or one node is already sorted

        # stop slow just before the middle, so the list can be cut
        slow, fast = head, head.next
        while fast and fast.next:
            slow = slow.next
            fast = fast.next.next

        second = slow.next
        slow.next = None   # the cut: without it the halves never shrink

        left = self.sortList(head)
        right = self.sortList(second)

        return self.merge(left, right)

    def merge(self, a: ListNode, b: ListNode) -> ListNode:
        dummy = ListNode()
        tail = dummy

        while a and b:
            if a.val <= b.val:
                tail.next, a = a, a.next
            else:
                tail.next, b = b, b.next
            tail = tail.next

        tail.next = a or b   # the rest is already sorted
        return dummy.next
```

---

### Common mistakes

**Forgetting to cut the list.** Splitting a list means severing it. Without `slow.next = None`, both halves are still joined and the left half is the whole list again.

Trace `head = [4, 2, 1, 3]`. The midpoint is found, `second` is taken, but nothing breaks the link, so the recursive call on the left half receives the entire list and the function calls itself on the same input for ever. The test gave up after 60 levels of recursion. The cut is the only thing that makes the subproblem smaller.

**Starting `fast` level with `slow`.** This is the opposite of the middle-of-the-list problem: here you need the node *before* the middle, so that the cut leaves a non-empty left half.

Trace `head = [2, 1]`. With both starting on the head, `slow` ends on the second node, `second` is `None`, and the left half is still both nodes, so the recursion repeats on an unchanged list and never bottoms out. Starting `fast` on `head.next` leaves `slow` on the first node, so a two-node list splits cleanly into one and one.

**Leaving out the base case.** Recursion needs somewhere to stop, and a list of zero or one node is already sorted.

Trace `head = [2, 1]`. Without the `if not head or not head.next` guard, the split and the recursive calls run regardless, and the one-node halves keep splitting into themselves. Again the recursion never bottoms out. The guard is one line and it is the terminating condition for the whole algorithm.

---

### Time and space complexity

#### Time: $O(n \log n)$

Each level of recursion splits the work in half, so there are about $\log n$ levels. Every level merges a total of `n` nodes, since the halves at that level cover the whole list between them. Multiply the two.

#### Space: $O(\log n)$

No extra nodes are created, but the recursion goes about $\log n$ levels deep, and each level holds a stack frame. This is the honest answer, and it is a common follow-up: truly constant space needs the bottom-up version of merge sort, which merges runs of size one, then two, then four, with no recursion at all. It is correct and fiddly, and worth mentioning rather than writing out under time pressure.

---

### Remember this

Merge sort is the right sort for a linked list, because merging needs no scratch space and no random access. Find the middle, **cut** the list there, sort both halves recursively, and merge. Start the fast pointer at `head.next` so the cut lands before the middle, or a two-node list recurses forever. $O(n \log n)$ time, $O(\log n)$ stack space.
