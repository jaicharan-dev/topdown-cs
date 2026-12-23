---
id: 1-tree-traversals-inorder-preorder-postorder
title: "Tree Traversals: Inorder, Preorder, Postorder"
description: "One walk, three orders, decided only by when you write the value down"
sidebar_position: 1
sidebar_class_name: sidebar-easy
---

<span className="badge badge--success margin-bottom--md">Easy</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Trees</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">DFS / Traversal</span>

> **Problem Statement:** Return the values of a binary tree in preorder, inorder and postorder. The three differ only in when a node is recorded relative to its two children.

---

### Examples

```text
Input:  root = [1,null,2,3]
Output:
  preorder   [1,2,3]
  inorder    [1,3,2]
  postorder  [3,2,1]

Explanation:
  The tree is 1 with a right child 2, which has
  a left child 3. Preorder records 1 first;
  inorder records 1 first too, because it has no
  left child at all.
```

```text
Input:  root = [1,2,3,4,5]
Output:
  preorder   [1,2,4,5,3]
  inorder    [4,2,5,1,3]
  postorder  [4,5,2,3,1]

Explanation:
  A full tree, where the three orders are
  genuinely different. Inorder puts the root in
  the middle; postorder puts it last.
```

```text
Input:  root = []
Output: [] for all three

Explanation:
  Nothing to record. The base case returns
  without appending, which is what makes every
  empty subtree harmless.
```

Note the first example: with no left child, preorder and inorder begin the same way, which is why a single test tells you less than you think.

---

### Constraints

```text
The number of nodes is in the range [0, 100].
-100 <= Node.val <= 100
```


### Picture it

Walk the tree the only way a tree can be walked: go as deep as you can down the left, then back up, then down the right. That walk is the same every time.

During it, you pass each node **three times**: once arriving, once coming back from the left child, and once coming back from the right child.

The three traversals are not three different walks. They are the same walk, with the value written down at a different one of those three moments:

```text
preorder   write on arrival,
           then left, then right

inorder    left first, write in the middle,
           then right

postorder  left, then right, write last
```

That is the whole idea. Once you see it, you never have to memorise the three orders again, because the code differs by the position of one line.

---

### How to think about it

Each traversal is the same three statements in a different order:

- **Preorder** writes the node, then recurses left, then right. The root comes out first, which is why it is the order used for copying a tree or serialising one: you meet a parent before its children.
- **Inorder** recurses left, writes, then recurses right. On a binary search tree this produces the values in **sorted order**, which is the single most useful fact in this whole block.
- **Postorder** recurses left, then right, then writes. Children are finished before their parent, which is what you want when a node's answer depends on its subtrees, such as computing heights, or when deleting a tree.

Every version stops immediately at an empty node. That base case is what ends the recursion, and it is also why an empty tree returns an empty list without any special handling.

Depth-first means the recursion stack holds one frame per level of the tree, so the memory is the tree's height, not its node count.

---

### Walking through the example

The tree is `1`, with no left child, a right child `2`, and `2` has a left child `3`.

**Preorder.** Write `1`. No left child. Go right to `2`, write `2`. Go left to `3`, write `3`. Result: `1, 2, 3`.

**Inorder.** At `1`, go left first: nothing. Write `1`. Go right to `2`, and at `2` go left first to `3`, where there is no left child, so write `3`. Back at `2`, write `2`. Result: `1, 3, 2`.

**Postorder.** At `1`, nothing on the left. Go right to `2`; at `2`, go left to `3`, which has no children, so write `3`. Back at `2`, no right child, so write `2`. Back at `1`, write `1`. Result: `3, 2, 1`.

Same walk each time. Only the moment of writing moved.

---

### The code

```python
class Solution:
    def preorder(self, root: TreeNode) -> list[int]:
        out = []

        def walk(node):
            if not node:
                return
            out.append(node.val)   # on arrival
            walk(node.left)
            walk(node.right)

        walk(root)
        return out

    def inorder(self, root: TreeNode) -> list[int]:
        out = []

        def walk(node):
            if not node:
                return
            walk(node.left)
            out.append(node.val)   # between the two children
            walk(node.right)

        walk(root)
        return out

    def postorder(self, root: TreeNode) -> list[int]:
        out = []

        def walk(node):
            if not node:
                return
            walk(node.left)
            walk(node.right)
            out.append(node.val)   # once both children are done
        walk(root)
        return out
```

---

### Common mistakes

**Recording the node at the wrong moment.** The three walks share one shape and differ by a single line's position, so it is easy to write one and believe it is another.

Trace `root = [1, null, 2, 3]` with the append placed on arrival, which is preorder, while intending inorder. The result is `[1, 2, 3]`. The correct inorder is `[1, 3, 2]`. The node `1` comes first in both, because it has no left child, so the two orders agree on the first value and part company afterwards. Always check against a tree where a node has both children.

**Leaving out the base case.** Every leaf has two empty children, and the recursion reaches both.

Trace `root = [1]`. Without `if not node: return`, the first recursive call receives `None` and reading `node.left` raises `AttributeError: 'NoneType' object has no attribute 'left'`. Returning early on an empty node is what lets every other line assume the node exists.

**Visiting the right child before the left.** The walks are defined left-first, and swapping the two recursive calls silently produces a mirrored order.

Trace `root = [2, 1, 3]`. An inorder walk that recurses right first returns `[3, 2, 1]`. The correct answer is `[1, 2, 3]`. Nothing crashes and nothing looks obviously wrong, which is why a reversed result on a symmetric-looking tree is worth a second look.

---

### Time and space complexity

#### Time: $O(n)$

Every node is visited once and written once, whichever order is used.

#### Space: $O(h)$

The recursion stack holds one frame per level, where `h` is the height of the tree. A balanced tree gives $O(\log n)$; a tree that is one long chain gives $O(n)$, which is the worst case.

The output list is $O(n)$ on top of that, but it is the answer rather than working memory.

---

### Remember this

All three traversals are one walk with the write happening at a different moment: on arrival for preorder, between the children for inorder, after both children for postorder. Inorder on a BST gives sorted values, preorder is natural for copying and serialising, postorder is for answers built from subtrees. $O(n)$ time, $O(h)$ stack space.
