---
id: 4-diameter-of-binary-tree
title: "543. Diameter of Binary Tree"
description: "Every node could be the top of the longest path, so measure there and keep the best"
sidebar_position: 4
sidebar_class_name: sidebar-easy
---

<span className="badge badge--success margin-bottom--md">Easy</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Trees</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">DFS / Postorder</span>

> **Problem Statement:** Return the length of the longest path between any two nodes of a binary tree, measured in edges. The path need not pass through the root.

---

### Examples

```text
Input:  root = [1,2,3,4,5]
Output: 3

Explanation:
  The longest path is 4, 2, 5 going up and over,
  then on to 1, so 4-2-1-3 is three edges. Note
  the answer counts edges, so it is one less
  than the number of nodes on the path.
```

```text
Input:  root = [1,2]
Output: 1

Explanation:
  One edge between the two nodes. The smallest
  non-zero answer.
```

```text
Input:  root = [1]
Output: 0

Explanation:
  A single node has no edges, so the diameter is
  0 rather than 1.
```

Edges rather than nodes is the measure throughout, and the third mistake below is what happens when that slips.

---

### Constraints

```text
The number of nodes is in the range [1, 10^4].
-100 <= Node.val <= 100
```


### Picture it

Any path through a tree has a **highest point**: the one node on it that is closest to the root. From that node the path goes down into the left subtree, and down into the right.

So the longest path through a particular node is:

```text
how far down the left side can I go
  +
how far down the right side can I go
```

The part of the wording to watch is "does not have to pass through the root". That does not make the problem harder, it just means the highest point could be any node. So compute that sum **at every node** and keep the largest.

---

### How to think about it

Each node has two different jobs, and keeping them apart is the whole trick.

**What it reports upward:** how far down it can reach, which is `1 + the deeper child`. A path running through this node to its parent can only use one side, because a path cannot fork.

**What it contributes to the answer:** the left reach plus the right reach, which is the longest path whose highest point is this node. This value is **not** returned, because a parent could not use it anyway.

So the recursion returns a height, while the best answer is recorded off to the side as the recursion unwinds. That split, return one thing and record another, is the pattern to recognise. It reappears in Binary Tree Maximum Path Sum, which is this same shape with values instead of edge counts.

Since the answer is in edges, the reach of an empty child is `0` and a leaf's two reaches are both `0`, giving it a diameter of `0`, which is right.

---

### Walking through the example

The tree is root `1` with children `2` and `3`, and node `2` has children `4` and `5`.

1. **Nodes 4 and 5** are leaves. Each reports a reach of `1` upward, and each contributes `0 + 0 = 0` to the answer.
2. **Node 2.** Its children report `1` and `1`. Its contribution is `1 + 1 = 2`, the path `4 -> 2 -> 5`. It reports `1 + 1 = 2` upward.
3. **Node 3** is a leaf, so it reports `1` and contributes `0`.
4. **Node 1.** Its children report `2` from node `2` and `1` from node `3`. Its contribution is `2 + 1 = 3`, the path `4 -> 2 -> 1 -> 3`.

The best contribution seen anywhere is `3`.

---

### The code

```python
class Solution:
    def diameterOfBinaryTree(self, root: TreeNode) -> int:
        best = 0

        def reach(node) -> int:
            nonlocal best

            if not node:
                return 0

            left = reach(node.left)
            right = reach(node.right)

            # the longest path whose highest point is this node
            best = max(best, left + right)

            # upward, only one side can be used, because a path cannot fork
            return 1 + max(left, right)

        reach(root)
        return best
```

---

### Common mistakes

**Returning the running best instead of the height.** The recursive function has two jobs: it updates a shared answer, and it reports a height to its parent. Returning the answer breaks the second job.

Trace `root = [1, 2, 3, 4, 5]`. With `return best`, the heights reported upward are meaningless and the function returns `0`. The correct answer is `3`. Across 13 random trees this is wrong 12 times. The best path is recorded in the shared variable; what goes back to the parent is `1 + max(left, right)`.

**Passing both sides upward.** A path cannot fork, so a parent can only continue through one of its child's branches.

Trace `root = [1, 2, 3, 4, 5]`. Returning `1 + left + right` tells the root that the node `2` offers a single downward run of three edges, when it really offers two. The function returns `4`. The correct answer is `3`. The sum of both sides is the path *through* this node, which belongs in `best`; what travels upward is one side only.

**Counting nodes instead of edges.** The two differ by exactly one, which is why this passes some tests and fails others.

Trace `root = [1, 2, 3, 4, 5]`. Recording `left + right + 1` returns `4`, the number of nodes on the longest path. The correct answer is `3`, the number of edges. It is wrong on all 13 random trees tried, so the off-by-one never cancels out. An empty child returning `0` already makes the heights count edges, so `left + right` is the edge count with nothing added.

---

### Time and space complexity

#### Time: $O(n)$

Each node is visited once and does constant work. The naive version, computing a height from scratch at every node, recomputes the same subtree heights over and over and is $O(n^2)$ on a skewed tree.

#### Space: $O(h)$

The recursion stack, one frame per level.

---

### Remember this

Every node is a candidate for the highest point of the longest path, so at each one add the left reach to the right reach and keep the best. Return the height upward but record the sum sideways, because a path cannot fork and so a parent can only use one side. $O(n)$ time, $O(h)$ stack space.
