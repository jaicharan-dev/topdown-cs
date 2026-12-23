---
id: 1-reverse-linked-list
title: "206. Reverse Linked List"
description: "Turn each arrow around, saving the next node before you destroy the link"
sidebar_position: 1
sidebar_class_name: sidebar-easy
---

<span className="badge badge--success margin-bottom--md">Easy</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Linked Lists</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Pointer Reversal</span>

> **Problem Statement:** Reverse a singly linked list and return the new head. The list may be empty.

---

### Examples

```text
Input:  head = [1,2,3,4,5]
Output: [5,4,3,2,1]

Explanation:
  Every arrow is turned round. No node moves and
  no node is rebuilt: only the next pointers
  change.
```

```text
Input:  head = [1,2]
Output: [2,1]

Explanation:
  The shortest list where anything happens. The
  old head becomes the tail, which is why the
  function cannot return head.
```

```text
Input:  head = []
Output: []

Explanation:
  An empty list reverses to an empty list. The
  loop never runs and prev is still None, which
  is exactly the right answer.
```

The empty list is allowed, and the loop handles it without a special case.

---

### Constraints

```text
The number of nodes is in the range [0, 5000].
-5000 <= Node.val <= 5000
```


### Picture it

Nothing moves in this problem. The nodes stay exactly where they are in memory; only the arrows between them turn around.

```text
before:  1 -> 2 -> 3 -> 4 -> 5 -> None
after:   None <- 1 <- 2 <- 3 <- 4 <- 5
```

Walk the list and flip each arrow to point at the node you just came from. The node that used to be last ends up with nothing pointing away from it, which makes it the new head, and the old head now points at nothing, which makes it the new tail.

---

### How to think about it

Flipping an arrow destroys the only route to the rest of the list. The moment you set a node's `next` to point backwards, whatever it used to point at is unreachable, because a singly linked list has no way to go forwards from anywhere else.

So the order of operations is the whole problem: **save the next node before rewriting the link**.

Keep three references:

- **`prev`**, the node already reversed, which the current node should now point at. It starts as `None`, because the old head must end up pointing at nothing.
- **`curr`**, the node being rewired right now.
- **`ahead`**, a temporary hold on the rest of the list, saved before the link is cut.

Each step saves, rewires, and shifts both markers forward. When `curr` falls off the end, `prev` is sitting on the last node it handled, which is the new head.

Returning `curr` at the end is a classic slip. By then it is `None`.

---

### Walking through the example

Take `1 -> 2 -> 3 -> 4 -> 5`, with `prev` as `None` and `curr` on node `1`.

1. **At node 1.** Save `2`. Point `1` at `None`. Now `prev` is `1`, `curr` is `2`. The reversed part is `1`.
2. **At node 2.** Save `3`. Point `2` at `1`. The reversed part is `2 -> 1`.
3. **At node 3.** Save `4`. Point `3` at `2`. The reversed part is `3 -> 2 -> 1`.
4. **At node 4.** Save `5`. Point `4` at `3`.
5. **At node 5.** Save `None`. Point `5` at `4`. Now `prev` is `5` and `curr` is `None`, so the loop ends.

`prev` holds `5`, the new head of `5 -> 4 -> 3 -> 2 -> 1`.

---

### The code

```python
class Solution:
    def reverseList(self, head: ListNode) -> ListNode:
        prev = None
        curr = head

        while curr:
            ahead = curr.next   # save it before the link is destroyed
            curr.next = prev
            prev = curr
            curr = ahead

        return prev   # curr is None by now, prev is the new head
```

---

### Common mistakes

**Overwriting `curr.next` before saving it.** The pointer being changed is the only route to the rest of the list, so once it is gone the rest is unreachable.

Trace `head = [1, 2, 3]`. Writing `curr.next = prev` first sets node 1's pointer to `None`. The next line, `curr = curr.next`, then reads that same freshly written `None` and the loop ends after one pass, returning `[1]`. The correct answer is `[3, 2, 1]`. Save the successor into a variable before touching the pointer.

**Returning `head`.** After the reversal, `head` points at the node that is now the *last* one, and its `next` is `None`.

Trace `head = [1, 2, 3]`. The reversal is done correctly, but node 1 ends up at the back with nothing after it, so returning `head` gives `[1]`. The correct answer is `[3, 2, 1]`. The new head is the old tail, which is what `prev` holds when the loop ends.

**Returning `curr`.** The loop ends precisely because `curr` has run off the end.

Trace `head = [1, 2, 3]`. The loop condition is `while curr`, so by the time it exits `curr` is `None` and the function returns an empty list. The correct answer is `[3, 2, 1]`. `curr` is one step past the end and `prev` is on the last node it visited, which is the new head.

---

### Time and space complexity

#### Time: $O(n)$

One pass, with a fixed amount of pointer work at each node.

#### Space: $O(1)$

Three references, no matter how long the list is. Nothing is copied and no new nodes are created.

The recursive version is elegant but costs $O(n)$ stack frames, one per node, which can overflow on a long list. The loop is the better answer when memory comes up.

---

### Remember this

Reversing a list is rewriting arrows, not moving nodes. Save the next node before you overwrite the link, or the rest of the list is lost. Keep `prev`, `curr` and a temporary, and return `prev` at the end, because `curr` has already run off the end. $O(n)$ time, $O(1)$ space.
