---
id: 4-consecutive-numbers
title: "180. Consecutive Numbers"
description: "Three copies of one table, and the window function that replaces all of them"
sidebar_position: 4
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Advanced Select and Joins</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">LAG</span>

**Background:** [LAG, LEAD and frames](../0-essentials/3-lag-lead-and-frames.md) · [ROW_NUMBER vs RANK vs DENSE_RANK](../../dbms-additional/23-rank-vs-dense-rank-vs-row-number.md) · [CTEs vs subqueries](../../dbms-additional/25-cte-vs-subquery.md)

> **Problem Statement:** `Logs` has `id`, an auto-incrementing primary key starting at 1, and `num`. Find all numbers that appear **at least three times consecutively**. Return them in a column called `ConsecutiveNums`.

```text
Input:            Output:
+----+-----+      +-----------------+
| id | num |      | ConsecutiveNums |
+----+-----+      +-----------------+
| 1  | 1   |      | 1               |
| 2  | 1   |      +-----------------+
| 3  | 1   |
| 4  | 2   |
| 5  | 1   |
| 6  | 2   |
| 7  | 2   |
+----+-----+
```

---

### Picture it

A tape of readings. You want the values that held steady for three readings in a row.

[Rising Temperature](../2-basic-joins/4-rising-temperature.md) needed to see two adjacent rows and joined the table to itself once. Three adjacent rows needs it twice, and from there the cost of the approach is obvious: n in a row means n minus one joins, and a query that has to be rewritten when the number changes.

---

### How to think about it

**The self join version.** Three copies, chained on consecutive ids, all holding the same number:

```sql
FROM Logs l1
JOIN Logs l2 ON l2.id = l1.id + 1
JOIN Logs l3 ON l3.id = l1.id + 2
WHERE l1.num = l2.num AND l2.num = l3.num
```

This leans on `id` being a **gapless** auto-increment, which the problem states. That assumption is worth flagging loudly, because in any real table it is false: a deleted or rolled-back row leaves a hole, and `id + 1` then skips past a row that was genuinely adjacent. Auto-increment guarantees uniqueness and ascending order, never contiguity. Rising Temperature was careful to join on dates rather than ids for the same reason; here the problem explicitly grants the assumption, which is the only thing that makes it safe.

It also needs `DISTINCT`. A run of four identical numbers produces two overlapping windows, so the number would be reported twice.

**The window function version**, which is the one to actually learn:

```sql
SELECT DISTINCT num AS ConsecutiveNums FROM (
  SELECT num,
         LAG(num, 1) OVER (ORDER BY id) AS prev1,
         LAG(num, 2) OVER (ORDER BY id) AS prev2
  FROM Logs
) t
WHERE num = prev1 AND num = prev2;
```

`LAG(num, n)` reaches back n rows in the given order. Two of them bring the previous two readings onto the current row, and the comparison is then ordinary. `LEAD` does the same forwards.

This version has three advantages, and they are the reasons window functions exist:

- **It reads the table once**, where the join reads it three times.
- **It does not assume contiguous ids.** It uses the row *before this one in id order*, which is what adjacency on a tape actually means. The join's `id + 1` asks a different and more fragile question.
- **It scales by editing a number.** Five in a row is three `LAG` calls, not four joins.

For the first two rows, `LAG` has nothing to reach back to and returns `NULL`, so the comparison is `NULL`, so those rows are not kept. That is correct without any special handling, and it is the `NULL` rule from [Find Customer Referee](../1-select/2-find-customer-referee.md) working in your favour again.

---

### Walking through the example

| id | num | prev1 | prev2 | three in a row? |
|---|---|---|---|---|
| 1 | 1 | NULL | NULL | no |
| 2 | 1 | 1 | NULL | no |
| 3 | 1 | 1 | 1 | **yes** |
| 4 | 2 | 1 | 1 | no |
| 5 | 1 | 2 | 1 | no |
| 6 | 2 | 1 | 2 | no |
| 7 | 2 | 2 | 1 | no |

Only id 3 qualifies, so the answer is `1`.

The tail of the data is the trap. Ids 6 and 7 are both 2, and id 4 is also 2, so the number 2 appears three times overall. It is never three times **consecutively**, because id 5 breaks the run. Any solution counting occurrences rather than runs returns 2 as well and is wrong.

---

### The query

```sql
SELECT DISTINCT num AS ConsecutiveNums
FROM (
  SELECT num,
         LAG(num, 1) OVER (ORDER BY id) AS prev1,
         LAG(num, 2) OVER (ORDER BY id) AS prev2
  FROM Logs
) t
WHERE num = prev1
  AND num = prev2;
```

---

### What the database actually does

Sort by `id`, then one pass computing both `LAG` values from a small buffer of recent rows, then filter and deduplicate. An index on `id`, which the primary key provides, supplies the order and removes the sort.

A window function has three parts, and this one uses only the middle one:

```sql
FUNCTION() OVER (PARTITION BY ... ORDER BY ... ROWS BETWEEN ... AND ...)
```

`PARTITION BY` restarts the computation per group, as in [Immediate Food Delivery II](../3-aggregate-functions/7-immediate-food-delivery-ii.md). `ORDER BY` defines the sequence, which is what `LAG` needs. The frame clause defines which surrounding rows a frame-sensitive function sees, and matters for running totals rather than for `LAG`.

Worth knowing for the general case: the "**gaps and islands**" problem. Finding the longest run, or every run of three or more rather than just which values have one, is solved by subtracting a row number from the sequence value, so that consecutive rows yield a constant that identifies the run:

```sql
SELECT num, COUNT(*) AS run_length
FROM (
  SELECT num, id - ROW_NUMBER() OVER (PARTITION BY num ORDER BY id) AS grp
  FROM Logs
) t
GROUP BY num, grp
HAVING COUNT(*) >= 3;
```

Within a run of the same `num`, `id` and the row number both increase by one, so their difference stays constant and changes when the run breaks. That constant becomes a group key. It is a genuinely clever trick, it is the standard answer to every run-length question in SQL, and it also answers this problem while handling any threshold.

---

### Remember this

`LAG(col, n) OVER (ORDER BY ...)` brings an earlier row's value onto the current row, so comparing neighbours needs no self join and reads the data once. Do not rely on ids being contiguous unless the problem promises it, because auto-increment guarantees order and uniqueness but never the absence of gaps. For runs of arbitrary length, subtract a row number from the sequence to turn each run into a constant group key.
