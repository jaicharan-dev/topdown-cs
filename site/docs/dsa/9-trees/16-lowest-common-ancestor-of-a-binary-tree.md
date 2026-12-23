---
id: 16-lowest-common-ancestor-of-a-binary-tree
title: "236. Lowest Common Ancestor of a Binary Tree"
description: "Each node reports what it found below, and the node that hears from both sides wins"
sidebar_position: 16
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Trees</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Depth-First Search</span>

> **Problem Statement:** Return the lowest node of a binary tree that has both `p` and `q` somewhere beneath it. A node counts as its own descendant. The tree is not ordered, so the values give no clue about position.

---

### Examples

```text
Input:
  root = [3,5,1,6,2,0,8,null,null,7,4]
  p = 5, q = 1
Output: 3

Explanation:
  The two targets are in different halves, so
  the root is the lowest node holding both.
```

```text
Input:  same tree, p = 5, q = 4
Output: 5

Explanation:
  4 is beneath 5, so the answer is 5 itself.
```

```text
Input:  same tree, p = 6, q = 4
Output: 5

Explanation:
  Both are under the 5, in different subtrees of
  it. The 5 is where the two searches meet.
```

The constraints promise unique values, and the first mistake below is what happens when you lean on that promise in the wrong way.

---

### Constraints

```text
The number of nodes is in the range [2, 10^5].
-10^9 <= Node.val <= 10^9
All values are unique, and p and q are both
present and different.
```


### Picture it

In the search tree version, comparisons told you which way to walk. Here there is no ordering at all, so a target could be absolutely anywhere. There is no direction to choose, which means both subtrees have to be searched.

So turn the question around. Instead of walking **down** looking for targets, let information come **up**.

Have every node report one thing: "did I find either target at or below me?" Then the answer is the node that hears yes from its **left** side and yes from its **right** side, because that is the lowest point where the two targets stop being in the same subtree.

---

### How to think about it

The recursion returns a node, with a meaning that has to be stated carefully: *something relevant found at or below here*, which is either one of the targets or the answer itself.

Three cases:

**Empty, or this node is one of the targets.** Return the node as it stands. Note that finding a target means stopping without looking below it, which is what makes a target that is an ancestor of the other still come out correct: the deeper one is never reported, so the shallower one travels up alone and wins.

**Both sides reported something.** The two targets are in different subtrees, so this node is where they meet. Return it.

**Only one side reported something.** Pass that report upward unchanged. Either it is a lone target still looking for its partner, or it is the answer already found deeper down, travelling to the top.

That last case is the part worth saying out loud. The same return value carries two different meanings at different moments, and the code cannot tell them apart. It does not need to: both are simply handed up.

This assumes, as the problem states, that both targets actually exist in the tree. If they might not, the answer has to be verified afterwards, because a lone target would be returned as though it were the ancestor.

---

### Walking through the example

The tree is root `3`, with `5` on the left and `1` on the right. The targets are `5` and `1`.

1. **At node 5.** It is a target, so it returns itself immediately. Its children are never explored.
2. **At node 1.** Also a target, so it returns itself.
3. **At node 3.** The left side reported `5`, the right side reported `1`. Both sides spoke, so `3` is the answer.

Now take the targets `5` and `4`, where `4` sits below `5`:

1. **At node 5.** It is a target, so it returns itself without exploring below, and `4` is never found.
2. **At node 1.** Nothing below it, so it returns nothing.
3. **At node 3.** Only the left side spoke, so it passes `5` upward, which is the correct answer.

---

### The code

```python
class Solution:
    def lowestCommonAncestor(self, root: TreeNode, p: TreeNode, q: TreeNode) -> TreeNode:
        # nothing here, or this node is one of the targets
        if not root or root is p or root is q:
            return root

        left = self.lowestCommonAncestor(root.left, p, q)
        right = self.lowestCommonAncestor(root.right, p, q)

        # heard from both sides, so the targets split here
        if left and right:
            return root

        # otherwise pass up whatever was found, if anything
        return left or right
```

---

### Common mistakes

**Matching on value instead of identity.** The constraints say the values are unique, and relying on it means the code breaks the moment the tree has a repeat, which is the usual follow-up.

Trace a tree whose root holds `1` and whose left subtree also contains a `1`, with the targets being that deeper `1` and its sibling `3`. Comparing `root.val == p.val` matches at the root and returns `1`. The correct answer is the node `2` above the two targets. The function receives node references, not values, so `is` is both safer and cheaper.

**Returning the current node when *either* side found something.** The current node is the answer only when both targets are below it, one on each side.

Trace `root = [3, 5, 1, 6, 2, 0, 8, null, null, 7, 4]` with `p = 6`, `q = 4`. With `if left or right: return root`, the first node that hears from either side claims to be the ancestor, and the root is returned. The correct answer is `5`. The test is `if left and right`.

**Not passing a single find upward.** When only one side reports something, that something has to keep travelling up so an ancestor further above can pair it with the other.

Trace the same tree with `p = 6`, `q = 4`. Returning `None` whenever both sides did not report means the `6` and the `4` are each found and then discarded, and the function returns `None`. The correct answer is `5`. The final `return left or right` is what carries a lone find up the tree, and it is also what makes the answer correct when one target is an ancestor of the other.

---

### Time and space complexity

#### Time: $O(n)$

Every node is visited at most once. Without an ordering to guide the search, there is no way to avoid examining the tree, though stopping at a target does prune whatever was below it.

#### Space: $O(h)$

The recursion stack.

---

### Remember this

With no ordering there is no direction to choose, so search both sides and let the answer come up. Return the node itself when it is a target, return this node when both sides report back, and otherwise pass up whichever single report arrived. That one return value means "a target" and "the answer" at different moments, and handing it up blindly is correct for both. $O(n)$ time, $O(h)$ stack space.
