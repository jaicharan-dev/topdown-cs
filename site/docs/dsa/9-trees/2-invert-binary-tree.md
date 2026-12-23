---
id: 2-invert-binary-tree
title: "226. Invert Binary Tree"
description: "Swap the two children at every node and let the recursion reach the rest"
sidebar_position: 2
sidebar_class_name: sidebar-easy
---

<span className="badge badge--success margin-bottom--md">Easy</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Trees</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">DFS / Postorder</span>

> **Problem Statement:** Invert a binary tree so that every node has its two children swapped, and return the root.

---

### Examples

```text
Input:  root = [4,2,7,1,3,6,9]
Output: [4,7,2,9,6,3,1]

Explanation:
  Every node has its children swapped, not just
  the root. The whole tree is reflected
  left to right.
```

```text
Input:  root = [2,1,3]
Output: [2,3,1]

Explanation:
  The smallest tree where anything visible
  happens. Only the root has children to swap.
```

```text
Input:  root = []
Output: []

Explanation:
  Nothing to invert. The function returns None
  without touching anything.
```

The work is the same at every node, which makes this the plainest recursion in the section.

---

### Constraints

```text
The number of nodes is in the range [0, 100].
-100 <= Node.val <= 100
```


### Picture it

Hold the tree up to a mirror. Everything that was on the left is now on the right, all the way down.

The useful observation is that mirroring is **local**. At any single node, mirroring means swapping its two children. If each child subtree then mirrors itself, the whole tree is mirrored.

So there is no clever structure to find here. Swap, then ask the children to do the same.

---

### How to think about it

The recursion is as short as recursion gets:

**If the node is empty**, there is nothing to mirror, so return.

**Otherwise**, swap its left and right children, then invert each of them.

The order does not matter here, which is unusual. You can swap first and then recurse into the new positions, or recurse first and swap afterwards. Both produce the same tree, because the swap and the recursion touch different things: the swap rearranges arrows at this node, while the recursion rearranges arrows further down.

That freedom is worth noticing, because most tree problems do care. Anything where a node's answer depends on its subtrees must recurse first, and anything passing information downward must act first.

An iterative version works too: put the root in a queue or stack, and for each node pulled out, swap its children and push them. Same work, no recursion stack.

---

### Walking through the example

The tree has root `4` with children `2` and `7`. Node `2` has children `1` and `3`, and node `7` has children `6` and `9`.

1. **At node 4.** Swap its children, so `7` is now on the left and `2` on the right.
2. **At node 7** (now the left child). Swap its children, so `9` is on the left and `6` on the right. Both are leaves, so their own calls do nothing.
3. **At node 2** (now the right child). Swap its children, so `3` is on the left and `1` on the right.

Reading the tree level by level now gives `4`, then `7, 2`, then `9, 6, 3, 1`.

---

### The code

```python
class Solution:
    def invertTree(self, root: TreeNode) -> TreeNode:
        if not root:
            return None

        # swapping here and recursing below are independent, so order is free
        root.left, root.right = root.right, root.left

        self.invertTree(root.left)
        self.invertTree(root.right)

        return root
```

---

### Common mistakes

**Forgetting to return the root.** The swap mutates the tree in place, so the tree really is inverted, and the function still hands back `None`.

Trace `root = [4, 2, 7, 1, 3, 6, 9]`. The tree afterwards is `[4, 7, 2, 9, 6, 3, 1]`, exactly right, but the function falls off the end and returns nothing. The caller sees an empty tree. This is a frustrating one, because printing the tree inside the function shows the correct answer.

**Swapping only at the root.** Dropping the recursive calls looks almost right on a small tree.

Trace `root = [4, 2, 7, 1, 3, 6, 9]`. Swapping just the root's two children gives `[4, 7, 2, 6, 9, 1, 3]`, where the top level is correct and the grandchildren are not. The correct answer is `[4, 7, 2, 9, 6, 3, 1]`. Compare carefully: the two differ only below the first level, which is exactly where a quick glance stops looking.

**Assigning the two children one after the other.** Writing `root.left = invertTree(root.right)` and then `root.right = invertTree(root.left)` reads the left pointer *after* it has already been overwritten.

Trace `root = [2, 1, 3]`. The first line sets `left` to the inverted right subtree. The second line then inverts the *new* left, which is that same subtree again, and assigns it to `right`. The result is `[2, 3, 3]`, with the left subtree duplicated and the original left lost. The correct answer is `[2, 3, 1]`. Python's `a, b = b, a` evaluates the right-hand side first, which is why the one-line swap has no such problem.

---

### Time and space complexity

#### Time: $O(n)$

Every node is visited exactly once, and the swap at each one is a constant amount of work.

#### Space: $O(h)$

The recursion stack, one frame per level, where `h` is the height. Balanced gives $O(\log n)$, a chain gives $O(n)$.

No new nodes are created. The existing ones are relinked, which is why the function can return the same root it was given.

---

### Remember this

Mirroring is local: swap the two children at a node, then let each subtree mirror itself. Unlike most tree problems the order is free here, because the swap and the recursive calls touch different links. $O(n)$ time, $O(h)$ stack space.
