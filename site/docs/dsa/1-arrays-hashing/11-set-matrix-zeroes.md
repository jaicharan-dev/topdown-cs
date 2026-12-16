---
id: 11-set-matrix-zeroes
title: "73. Set Matrix Zeroes"
description: "Write the notes in the first row and column, then wipe"
sidebar_position: 11
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Arrays & Hashing</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Matrix Manipulation</span>

> **Problem Statement:** Wherever the `m x n` matrix holds a `0`, set that cell's entire row and entire column to `0`. Modify it in place, using constant extra memory beyond the matrix itself.

---

### Examples

```text
Input:  matrix = [[1,1,1],[1,0,1],[1,1,1]]
Output: [[1,0,1],[0,0,0],[1,0,1]]

Explanation:
  One zero at the centre wipes the middle row
  and the middle column. The four corners are
  in neither, so they survive.
```

```text
Input:  matrix = [[0,1,2,0],[3,4,5,2],[1,3,1,5]]
Output: [[0,0,0,0],[0,4,5,0],[0,3,1,0]]

Explanation:
  Two zeros, both in row 0, so that row goes
  and so do columns 0 and 3. Only 4, 5, 3 and 1
  are left. Zeros in the first row and column
  are what make this case worth testing.
```

```text
Input:  matrix = [[1,0],[1,1]]
Output: [[0,0],[1,0]]

Explanation:
  The zero is in row 0, so the whole first row
  goes, but the first column must not. Code
  that lets the corner cell stand for both the
  row and the column wipes everything here.
```

---

### Constraints

```text
m == matrix.length
n == matrix[0].length
1 <= m, n <= 200
-2^31 <= matrix[i][j] <= 2^31 - 1
```

Values span the whole 32-bit range, so there is no spare sentinel value to mark a doomed cell with. That is why the marks have to live in cells that were going to be `0` anyway.

The follow up names three solutions in order: $O(m n)$ space, then $O(m + n)$ space, then constant. The constant one is what is written here.

---

### Picture it

The obvious attempt is to walk the matrix and, every time you meet a `0`, wipe its row and column on the spot.

That destroys the matrix. The zeros you just wrote are indistinguishable from the zeros that were there to begin with, so when the walk reaches one of them it wipes another row and column, which creates more zeros, and the damage spreads until almost everything is `0`.

So the job splits into two stages that must not be mixed. First work out which rows and columns are doomed. Only then wipe them.

---

### How to think about it

Keeping a list of doomed rows and a list of doomed columns works perfectly and is easy to explain. It costs memory proportional to the width plus the height of the matrix. The problem asks for constant extra memory, so the lists have to go somewhere else.

The idea is to store the notes inside the matrix, in cells that are already doomed anyway.

Use the first row as the notes about columns, and the first column as the notes about rows. If the cell at row `i`, column `j` is `0`, write a `0` into the first cell of row `i` and the first cell of column `j`. Those marker cells end up zero in the final answer regardless, so nothing is lost by scribbling on them.

There is one cell this cannot handle. The corner cell belongs to the first row and the first column at the same time, so it cannot carry two separate pieces of information. Give the first column its own single boolean variable, and let the corner cell speak only for the first row. One extra variable is still constant memory.

The order of operations then matters:

1. **Scan and mark**, reading each cell and writing markers into the first row and column.
2. **Wipe the inside**, from row `1` and column `1` onward, reading the markers. The inside is wiped first because the markers must stay readable while it happens.
3. **Wipe the first row and the first column last**, once nothing else needs to read them.

---

### Walking through the example

Start with:

```text
1 1 1
1 0 1
1 1 1
```

**Scan and mark.** The only `0` is at row `1`, column `1`. So write `0` into the first cell of row `1`, and into the first cell of column `1`:

```text
1 0 1
0 0 1
1 1 1
```

**Wipe the inside**, looking only at cells from row `1` and column `1` onward. Row `1` is marked, so its remaining cells go to `0`. Column `1` is marked, so its remaining cells go to `0`:

```text
1 0 1
0 0 0
1 0 1
```

**Finish the first row and column.** The corner cell is `1`, so the first row stays. The boolean for the first column was never set, so the first column stays. That is the final answer.

---

### The code

```python
class Solution:
    def setZeroes(self, matrix: list[list[int]]) -> None:
        rows, cols = len(matrix), len(matrix[0])
        first_col_zero = False

        # 1. mark, using row 0 and column 0 as the notes
        for i in range(rows):
            if matrix[i][0] == 0:
                first_col_zero = True
            for j in range(1, cols):
                if matrix[i][j] == 0:
                    matrix[i][0] = 0
                    matrix[0][j] = 0

        # 2. wipe the inside while the notes are still readable
        for i in range(1, rows):
            for j in range(1, cols):
                if matrix[i][0] == 0 or matrix[0][j] == 0:
                    matrix[i][j] = 0

        # 3. the notes themselves, last of all
        if matrix[0][0] == 0:
            for j in range(cols):
                matrix[0][j] = 0

        if first_col_zero:
            for i in range(rows):
                matrix[i][0] = 0
```

Notice that the marking loop starts its inner scan at column `1`. Column `0` is handled by the boolean instead, which is what keeps the corner cell free to speak for the first row.

---

### Common mistakes

**Wiping as you scan.** The zeros you write are indistinguishable from the zeros that were already there, so the walk keeps meeting its own output and wiping more. The damage spreads: on `[[1,1,1],[1,0,1],[1,1,1]]` the result is `[[1,0,0],[0,0,0],[0,0,0]]` instead of `[[1,0,1],[0,0,0],[1,0,1]]`. Decide everything first, then wipe.

**Wiping the first row and column before the inside.** They are the notes, and the inside loop still has to read them. Clear them early and every later lookup sees a `0`, so every remaining cell is wiped. On `[[0,1,2,0],[3,4,5,2],[1,3,1,5]]` the whole matrix comes back as zeros instead of keeping `4`, `5`, `3` and `1`. The notes go last, once nothing needs them.

**Letting the corner cell speak for both the first row and the first column.** `matrix[0][0]` sits in both, so it cannot carry two independent facts, and without a separate flag the two get confused. On `[[1,0],[1,1]]` the zero is in row 0 only, but the single corner marker wipes the first column too and the result is `[[0,0],[0,0]]` where `[[0,0],[1,0]]` was expected. One extra boolean for the first column is still constant memory, and it is what keeps the corner free to mean one thing.

---

### Time and space complexity

Call the matrix `m` rows by `n` columns.

#### Time: $O(m n)$

Two full passes over the matrix, one to mark and one to wipe, plus two single-line passes at the end. Each cell is read a constant number of times, so the work tracks the number of cells.

#### Space: $O(1)$

One boolean, and that is all. The notes live inside the matrix in cells that were destined to be zero anyway, so no storage grows with the size of the input. Keeping separate lists of doomed rows and columns would have been $O(m + n)$.

---

### Remember this

Mark first, wipe afterwards, or your own zeros get mistaken for the originals. Store the marks in the first row and the first column, keep one boolean for the first column because the corner cell cannot do two jobs, wipe the inside before touching the markers, and do the first row and column last. $O(m n)$ time, $O(1)$ space.
