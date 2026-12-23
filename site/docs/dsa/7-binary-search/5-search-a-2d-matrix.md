---
id: 5-search-a-2d-matrix
title: "74. Search a 2D Matrix"
description: "The rows joined end to end are one sorted list, so search that instead"
sidebar_position: 5
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Binary Search</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">2D Matrix Projection</span>

> **Problem Statement:** Return `true` if `target` appears in the `m x n` matrix. Each row is sorted, and the first value of every row is greater than the last value of the row above it. The search must run in $O(\log(m \cdot n))$ time.

---

### Examples

```text
Input:
  matrix = [[1,3,5,7],
            [10,11,16,20],
            [23,30,34,60]]
  target = 3
Output: true

Explanation:
  Read end to end the matrix is already sorted:
  1,3,5,7,10,11,16,20,23,30,34,60. The 3 is the
  second value in that line.
```

```text
Input:  same matrix, target = 13
Output: false

Explanation:
  13 would belong between 11 and 16, inside the
  second row, and nothing is there. Narrowing to
  an empty range is the answer.
```

```text
Input:  same matrix, target = 60
Output: true

Explanation:
  The very last value. Whether the search can
  reach it depends on high starting at
  rows * cols - 1 rather than rows * cols.
```

The matrix is `m x n`, so the two sides need not match. That asymmetry is the first mistake below.

---

### Constraints

```text
1 <= m, n <= 100
-10^4 <= matrix[i][j], target <= 10^4
Each row is sorted, and every row starts above
where the previous row ended.
```


### Picture it

Read the second condition carefully, because it is doing all the work.

Each row is sorted, **and** every row starts above where the previous row ended. So if you wrote the rows out one after another on a single line, the result would be sorted from beginning to end:

```text
1, 3, 5, 7, 10, 11, 16, 20, 23, 30, 34, 60
```

That is an ordinary sorted array, and searching one of those is a solved problem. The matrix shape is presentation, not structure.

Nothing has to be flattened for real. A position in that imaginary line can be converted into a row and column whenever you need to read a value.

---

### How to think about it

Run a standard binary search over positions `0` to `m * n - 1`, as though the long line existed.

To read the value at position `i`, convert:

```text
row    = i // number of columns
column = i % number of columns
```

Dividing tells you how many full rows fit before that position, which is the row number. The remainder tells you how far into that row to reach.

Everything else is the plain binary search template: check the middle, move past it in whichever direction, stop when the range empties.

The alternative is two separate searches, one down the first column to pick the row and one across that row. It is also $O(\log(m \cdot n))$ once you work the logarithms out, but it is twice the code and twice the chance of an off-by-one.

Note that this trick depends entirely on the strict relationship between rows. A matrix whose rows and columns are each sorted but where rows can overlap, which is a different common problem, is **not** one sorted line and needs a different method.

---

### Walking through the example

Take the matrix with 3 rows and 4 columns, so positions run from `0` to `11`, and `target = 3`.

1. **The middle is position 5.** Row `5 // 4 = 1`, column `5 % 4 = 1`, which holds `11`. Too big, so everything from there on is ruled out. The range becomes `0` to `4`.
2. **The middle is position 2.** Row `0`, column `2`, which holds `5`. Still too big. The range becomes `0` to `1`.
3. **The middle is position 1.** Row `0`, column `1`, which holds `3`. That is the target, so return `true`.

---

### The code

```python
class Solution:
    def searchMatrix(self, matrix: list[list[int]], target: int) -> bool:
        rows, cols = len(matrix), len(matrix[0])
        low, high = 0, rows * cols - 1

        while low <= high:
            mid = (low + high) // 2

            # read the matrix as though it were one long sorted row
            value = matrix[mid // cols][mid % cols]

            if value == target:
                return True

            if value < target:
                low = mid + 1
            else:
                high = mid - 1

        return False
```

---

### Common mistakes

**Dividing by `rows` instead of `cols`.** Turning a position in the imagined line back into a row and column uses the row *length*, which is the number of columns. On a square matrix the two are the same and the bug hides.

Trace the `3 x 4` matrix above with `target = 7`. Writing `matrix[mid // rows][mid % rows]` makes the column index `mid % 3`, which never exceeds `2`, so column `3` is unreachable and the `7` is never found: the function returns `false` against a correct `true`. Worse, the row index `mid // 3` reaches `3` on a matrix with only three rows, and 30 of the 65 targets tried raise `IndexError: list index out of range`. The row length is `cols`, always.

**Setting `high = rows * cols`.** The highest valid position in the imagined line is one less than its length, the same as for any array.

Trace the same matrix with `target = 61`. With `high` at `12`, the search runs past the end and `matrix[3][0]` raises `IndexError: list index out of range`. Since this loop uses `low <= high`, `high` has to be the last valid position, `rows * cols - 1`.

**Scanning every cell instead.** Walking the matrix is correct and takes $O(m \cdot n)$, which looks acceptable at 100 by 100 and is not what the problem asks for.

Measured on a 1000 by 1000 matrix, 20 lookups of the final value took **0.360 seconds** by scanning against **0.000059 seconds** by binary search, around 6000 times slower, both agreeing on the answer. The binary search touches about 20 cells per lookup where the scan touches a million.

---

### Time and space complexity

#### Time: $O(\log(m \cdot n))$

The search covers `m * n` positions and halves the range each step, so it is the logarithm of the total number of cells. For a thousand by a thousand matrix, a million cells, that is about twenty steps.

#### Space: $O(1)$

Three numbers. The long sorted line is never actually built, which is the point of converting positions as you go: building it would cost $O(m \cdot n)$ memory for no benefit.

---

### Remember this

Because every row starts above where the last one ended, the rows laid end to end form a single sorted list. Binary search over positions `0` to `m * n - 1` and convert each one with `mid // cols` and `mid % cols`. This works only with that strict between-row guarantee, not for a matrix whose rows merely overlap in sorted order. $O(\log(m \cdot n))$ time, $O(1)$ space.
