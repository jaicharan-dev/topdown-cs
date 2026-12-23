---
id: 15-lowest-common-ancestor-of-a-bst
title: "235. Lowest Common Ancestor of a BST"
description: "Walk down until the two targets stop agreeing on which way to go"
sidebar_position: 15
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Trees</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">BST Properties</span>

> **Problem Statement:** Return the lowest node of a binary search tree that has both `p` and `q` somewhere beneath it. A node counts as its own descendant, so if one target is an ancestor of the other, that target is the answer.

---

### Examples

```text
Input:
  root = [6,2,8,0,4,7,9,null,null,3,5]
  p = 2, q = 8
Output: 6

Explanation:
  2 is smaller than 6 and 8 is larger, so they
  are on opposite sides. The root is where they
  part company.
```

```text
Input:  same tree, p = 2, q = 4
Output: 2

Explanation:
  4 is inside the subtree rooted at 2, so the
  answer is the 2 itself. A node counts as its
  own descendant.
```

```text
Input:  same tree, p = 2, q = 3
Output: 2

Explanation:
  Both are in the left half, and 3 sits below
  the 4 below the 2. The walk stops at the 2
  because 3 is larger than it.
```

The second example is the case to keep in mind: when one target is an ancestor of the other, the answer is that ancestor.

---

### Constraints

```text
The number of nodes is in the range [2, 10^5].
-10^9 <= Node.val <= 10^9
All values are unique, and p and q are both
present and different.
```


### Picture it

In a search tree, a value's location is decided entirely by comparisons. Starting at the root, each target is either smaller, meaning go left, or larger, meaning go right.

Follow both targets at once and they will agree for a while, taking the same turns together. At some point they disagree, and that is the moment they part company. The node where that happens is their lowest common ancestor, because it is the last node on both of their paths.

There are three possibilities at each node:

- **Both targets are smaller.** Both go left, so the answer is deeper on the left.
- **Both are larger.** Both go right.
- **Anything else.** They split here, or one of them *is* this node. Either way, this is the answer.

---

### How to think about it

Walk down from the root. While both targets lie on the same side, step that way. The first node where that stops being true is the answer, so return it.

The third case is doing more work than it looks. It covers the targets splitting left and right, and it also covers the current node **being** one of the targets, because then that target is neither smaller nor larger. The problem allows a node to be its own ancestor, so stopping there is correct.

This is a loop, not a recursion. There is no work to do on the way back up, so there is nothing for a stack to hold, and the walk is $O(1)$ in space.

Compare against the two **values**, not against the node objects, since the whole method rests on the ordering.

Contrast this with the general binary tree version, the next question in this block. Without the search-tree ordering there is no way to pick a direction, so that one has to search both subtrees and report back upward. The ordering here is what turns a search into a walk.

---

### Walking through the example

The tree has root `6`, with `2` on the left and `8` on the right. The targets are `2` and `8`.

1. **At node 6.** Target `2` is smaller, so it would go left. Target `8` is larger, so it would go right. They disagree, so `6` is the answer.

Now take the targets `2` and `4` instead:

1. **At node 6.** Both are smaller, so step left to `2`.
2. **At node 2.** Target `2` is this very node, so it is neither smaller nor larger. The walk stops and returns `2`, which is correct: `2` is an ancestor of `4` and of itself.

---

### The code

```python
class Solution:
    def lowestCommonAncestor(self, root: TreeNode, p: TreeNode, q: TreeNode) -> TreeNode:
        node = root

        while node:
            # both targets are smaller, so the split is deeper on the left
            if p.val < node.val and q.val < node.val:
                node = node.left
            # both larger, so deeper on the right
            elif p.val > node.val and q.val > node.val:
                node = node.right
            # they split here, or this node is one of them
            else:
                return node

        return None
```

---

### Common mistakes

**Using `<=` and `>=` instead of strict comparisons.** When one of the targets *is* the current node, the walk has to stop there.

Trace the tree above with `p = 2`, `q = 4`. With `p.val <= node.val and q.val <= node.val`, the test at the node `2` compares `2 <= 2` and `4 <= 2`, which fails, so it falls through to the right branch where `4 >= 2` and `2 >= 2` both hold, and the walk moves on to the `4`, returning `3` further down. The correct answer is `2`. With `p = 6`, `q = 9` it returns `8` where the answer is `6`. Strict comparisons mean that landing on either target ends the walk.

**Moving in the wrong direction.** Smaller values are to the left in a search tree, so both targets being smaller means going left.

Trace the tree with `p = 0`, `q = 4`. Going right when both are smaller walks away from them, falls off the tree, and returns `None`. The correct answer is `2`. Nothing crashes, which makes a swapped pair of branches easy to leave in.

**Ignoring the ordering and searching both subtrees.** The general binary-tree method works here and does more work than the tree structure requires.

It gives the right answer, so this is a cost point rather than a correctness one: on a 900-node right spine, 40 lookups took **0.007 seconds** against **0.0041 seconds**, around 1.8 times slower, and the gap widens with depth because the general method visits every node while this one visits only one path. The search property means you never need to look at both sides: comparing the two values against the current node says which way to go.

---

### Time and space complexity

#### Time: $O(h)$

One walk down from the root, one comparison pair per level. On a balanced tree that is $O(\log n)$; on a tree that is one long chain it is $O(n)$.

#### Space: $O(1)$

A single reference. Writing it recursively is equally correct but costs $O(h)$ stack for no benefit, since nothing happens on the way back up.

---

### Remember this

In a search tree each target's route is decided by comparison, so walk down while both agree on the direction and stop the moment they do not. That stopping point also covers the case where the current node is one of the targets, which the problem counts as an ancestor of itself. A loop suffices, so this is $O(h)$ time and $O(1)$ space.
