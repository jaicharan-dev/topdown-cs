---
id: 3-maximum-depth-of-binary-tree
title: "104. Maximum Depth of Binary Tree"
description: "A node's depth is one more than the deeper of its two children"
sidebar_position: 3
sidebar_class_name: sidebar-easy
---

<span className="badge badge--success margin-bottom--md">Easy</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Trees</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">DFS / Postorder</span>

> **Problem Statement:** Return the maximum depth of a binary tree, counting the nodes along the longest path from the root down to a leaf.

---

### Examples

```text
Input:  root = [3,9,20,null,null,15,7]
Output: 3

Explanation:
  The longest path is 3, 20, 15 or 3, 20, 7,
  three nodes either way. Depth is counted in
  nodes here, not edges.
```

```text
Input:  root = [1,null,2]
Output: 2

Explanation:
  A single chain. Both nodes count, so a tree
  with no branching still has depth 2.
```

```text
Input:  root = []
Output: 0

Explanation:
  Nothing contributes no depth. This is the base
  case, and it is what every leaf's two empty
  children return.
```

Depth is in nodes, so a single node has depth 1 and an empty tree has depth 0. Mixing those up is the second mistake below.

---

### Constraints

```text
The number of nodes is in the range [0, 10^4].
-100 <= Node.val <= 100
```


### Picture it

Ask the question at a single node and the answer almost writes itself.

How deep is the tree hanging below me? However deep my deeper child is, plus one for me.

```text
depth(node) =
  1 + the larger of depth(left)
                and depth(right)
```

An empty spot has depth zero. That is the whole problem: one line of arithmetic and one base case.

This is the shape that nearly every tree problem in this block takes. A node's answer is built from its children's answers, so the recursion has to finish the children **before** the parent can respond. That is postorder.

---

### How to think about it

**Empty node:** return `0`. There is nothing there, so it contributes no depth. This also handles an entirely empty tree with no extra code.

**Any other node:** ask both children how deep they are, take the larger, add one for the node itself.

The `+ 1` is where the counting convention lives. This problem counts **nodes** on the path, so a single leaf has depth `1`. Some versions of the same question count **edges**, where a single leaf is `0`. Nothing about the recursion changes, only what the base case returns, so read the wording before writing.

A breadth-first version is also fine: walk the tree level by level and count how many levels you complete. It uses a queue whose width can be $O(n)$ rather than a stack whose depth is $O(h)$, so on a wide tree it costs more, and on a very deep one it costs less.

---

### Walking through the example

The tree is root `3`, with children `9` and `20`, and `20` has children `15` and `7`.

1. **At node 9**, a leaf. Both children are empty and return `0`, so its depth is `1 + 0 = 1`.
2. **At node 15 and node 7**, both leaves, so both have depth `1`.
3. **At node 20.** Its children report `1` and `1`, so its depth is `1 + 1 = 2`.
4. **At node 3.** Its children report `1` from node `9` and `2` from node `20`. The larger is `2`, so the depth is `1 + 2 = 3`.

The answer is `3`, the path `3 -> 20 -> 15`.

---

### The code

```python
class Solution:
    def maxDepth(self, root: TreeNode) -> int:
        if not root:
            return 0   # nothing here contributes no depth

        # both children have to answer before this node can
        return 1 + max(self.maxDepth(root.left), self.maxDepth(root.right))
```

---

### Common mistakes

**Using `min` instead of `max`.** The two read almost identically and answer different questions. The smallest depth is problem 111, not this one.

Trace `root = [3, 9, 20, null, null, 15, 7]`. With `min`, the root takes the shallower branch, the `9`, and the function returns `2`. The correct answer is `3`. The longest path is asked for, so the deeper of the two children wins.

**Returning `0` for a leaf.** It is tempting to add a special case saying a leaf has no depth below it, which quietly loses a level.

Trace `root = [3, 9, 20, null, null, 15, 7]`. Treating a leaf as depth `0` means the `15` and `7` contribute nothing, the `20` reports `1`, and the root reports `2`. The correct answer is `3`. The only case that returns `0` is the empty tree. A leaf returns `1`, which the general line already gives without a special case.

**Dropping the empty-node guard.** A node with one child still has one empty child, and the recursion visits it.

Trace `root = [1, 2]`, where the root has a left child and no right. Without `if not root: return 0`, the call on the missing right child reads `root.left` on `None` and raises `AttributeError: 'NoneType' object has no attribute 'left'`. Checking only for a leaf is not enough: half-empty nodes are the common case in a real tree.

---

### Time and space complexity

#### Time: $O(n)$

Every node is asked exactly once, and each answer is one comparison and one addition.

#### Space: $O(h)$

The recursion stack holds one frame per level, so it is the height of the tree. Balanced gives $O(\log n)$. A tree that is one long chain gives $O(n)$, and that is also the case where a recursive solution can run out of stack on very large inputs.

---

### Remember this

A node's depth is one more than its deeper child, and an empty spot is zero. That makes this the simplest example of the pattern used throughout tree problems: finish the children, then answer for the parent. Check whether the question counts nodes or edges, because that changes only the base case. $O(n)$ time, $O(h)$ stack space.
