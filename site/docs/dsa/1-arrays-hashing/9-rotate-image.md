---
id: 9-rotate-image
title: "48. Rotate Image"
description: "Flip the matrix along its diagonal, then mirror each row"
sidebar_position: 9
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Arrays & Hashing</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Matrix Manipulation</span>

> **Problem Statement:** Rotate the `n x n` matrix `matrix` by 90 degrees clockwise. Modify it in place: you may not allocate a second matrix and return that instead.

---

### Examples

```text
Input:  matrix = [[1,2,3],[4,5,6],[7,8,9]]
Output: [[7,4,1],[8,5,2],[9,6,3]]

Explanation:
  The first column read bottom to top, 7 4 1,
  becomes the first row. The centre 5 does not
  move, and neither does any diagonal cell.
```

```text
Input:  matrix = [[1,2],[3,4]]
Output: [[3,1],[4,2]]

Explanation:
  The smallest case with anything to move. Four
  cells rotate as a single cycle.
```

```text
Input:  matrix = [[1]]
Output: [[1]]

Explanation:
  One cell, which is its own diagonal, so
  nothing happens. Both loops run zero times.
```

---

### Constraints

```text
n == matrix.length == matrix[i].length
1 <= n <= 20
-1000 <= matrix[i][j] <= 1000
```

The matrix is always square, which is what makes the transpose-then-reverse pair work. The same approach on a rectangular matrix is not even shape-correct, since rotating an `m x n` matrix gives an `n x m` one, and that cannot be done in place.

At most 20 on a side, so there is no performance pressure here at all. The whole difficulty is the index work.

---

### Picture it

Rotating by hand, you can see where things have to end up. The first column, read from the bottom up, becomes the first row. The old bottom-left corner becomes the new top-left corner.

You could work out the destination of every single cell and move it there directly, but those moves chain into cycles of four cells that all have to shuffle at once, and the index arithmetic is easy to get wrong under pressure.

There is a much easier route. The rotation can be built out of two moves that are each trivial on their own.

---

### How to think about it

**Move one: flip along the main diagonal.** Swap the cell at row `i`, column `j` with the cell at row `j`, column `i`. The diagonal running from the top-left to the bottom-right stays where it is, and everything else reflects across it. Rows become columns.

**Move two: reverse each row.** Mirror every row left to right.

After the flip, row `i` holds what used to be column `i`, but read from the top down. A clockwise rotation needs that column read from the bottom up. Reversing the row is exactly that correction.

The reason to do it this way is that each move is one obvious loop, both happen in place, and neither needs you to reason about four-cell cycles.

One detail in the flip: the inner loop must start at `j = i + 1`, not at `j = 0`. Swapping the whole square would swap every pair twice and leave the matrix exactly as it started. Only the half above the diagonal should be visited.

---

### Walking through the example

Start with:

```text
1 2 3
4 5 6
7 8 9
```

**Flip along the diagonal.** `2` and `4` trade places, `3` and `7` trade places, `6` and `8` trade places. The diagonal `1`, `5`, `9` does not move.

```text
1 4 7
2 5 8
3 6 9
```

**Reverse each row.**

```text
7 4 1
8 5 2
9 6 3
```

That is the input turned 90 degrees clockwise.

---

### The code

```python
class Solution:
    def rotate(self, matrix: list[list[int]]) -> None:
        n = len(matrix)

        # flip across the main diagonal, visiting only the upper half
        for i in range(n):
            for j in range(i + 1, n):
                matrix[i][j], matrix[j][i] = matrix[j][i], matrix[i][j]

        # mirror every row left to right
        for row in matrix:
            row.reverse()
```

For an anticlockwise rotation the same two moves work, in the other order: reverse each row first, then flip along the diagonal.

---

### Common mistakes

**Starting the inner transpose loop at `j = 0`.** That visits every pair of cells twice, once as `(i, j)` and once as `(j, i)`, and the second swap undoes the first. The transpose becomes a no-op, so all that is left is the row reversal: on the 3 by 3 example the result is `[[3,2,1],[6,5,4],[9,8,7]]`, which is each row reversed and nothing rotated. Start the inner loop at `j = i + 1` so only the half above the diagonal is visited.

**Reversing the rows before transposing.** Both moves are needed and the order decides the direction. Reverse first and you get an anticlockwise rotation: the 3 by 3 example comes back as `[[3,6,9],[2,5,8],[1,4,7]]` instead of `[[7,4,1],[8,5,2],[9,6,3]]`. Transpose then reverse rows is clockwise; reverse rows then transpose is anticlockwise. Worth knowing both, since interviewers ask for the other direction.

**Building a new matrix and returning it.** The signature returns `None` and the judge inspects the matrix it handed you, so a function that computes the right answer into a fresh list leaves the caller's matrix untouched. The rotation is correct and the test still fails, reporting the original `[[1,2,3],[4,5,6],[7,8,9]]`. If you do build one, copy it back with `matrix[:] = result`, though at that point you have spent the $O(n^2)$ memory the problem was steering you away from.

---

### Time and space complexity

#### Time: $O(n^2)$

A square matrix of side `n` holds `n` squared cells, and any honest rotation has to touch all of them. The flip visits each cell above the diagonal once, which is about half of them, and the reversing pass touches every cell once more. Constant multiples do not change the shape, so this is $O(n^2)$, and you cannot do better.

#### Space: $O(1)$

Every move is a swap between two cells of the matrix itself. No second matrix, no temporary row, just a handful of loop variables. That is what the problem means by in place.

---

### Remember this

A clockwise rotation is a flip along the main diagonal followed by reversing each row. Only visit the half above the diagonal when flipping, or every swap happens twice and nothing changes. $O(n^2)$ time, because every cell has to move, and $O(1)$ space.
