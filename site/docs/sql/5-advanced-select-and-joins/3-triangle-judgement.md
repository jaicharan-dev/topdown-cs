---
id: 3-triangle-judgement
title: "610. Triangle Judgement"
description: "CASE as an expression, and computing a column rather than filtering rows"
sidebar_position: 3
sidebar_class_name: sidebar-easy
---

<span className="badge badge--success margin-bottom--md">Easy</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Advanced Select and Joins</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">CASE</span>

**Background:** [query execution order](../../dbms-essential/6-sql-query-execution-order.md)

> **Problem Statement:** `Triangle` has `x`, `y` and `z`, three line segment lengths. For **every** row, report whether the three can form a triangle, as `'Yes'` or `'No'` in a column called `triangle`.

```text
Input:               Output:
+----+----+----+     +----+----+----+----------+
| x  | y  | z  |     | x  | y  | z  | triangle |
+----+----+----+     +----+----+----+----------+
| 13 | 15 | 30 |     | 13 | 15 | 30 | No       |
| 10 | 20 | 15 |     | 10 | 20 | 15 | Yes      |
+----+----+----+     +----+----+----+----------+
```

---

### Picture it

Three sticks on a table. Can they close into a triangle? Only if no single stick is longer than the other two laid end to end. Lay 13 and 15 against 30 and they fall 2 short, so that one cannot close.

Every row gets an answer. **Nothing is filtered out**, which is the structural difference from everything in the Select section, where a condition decided which rows survived. Here the condition decides what a column says.

---

### How to think about it

**The geometry.** The triangle inequality: the sum of any two sides must exceed the third. All three have to hold:

```text
x + y > z
x + z > y
y + z > x
```

Strictly greater, not `>=`. With `13 + 15 = 28` against 30 it fails anyway, but the boundary case matters: sides of 1, 2 and 3 give `1 + 2 = 3`, which is not greater than 3, and those three sticks lie flat in a line rather than forming a triangle. A **degenerate triangle** has zero area and the convention is that it is not a triangle, so `>` is right and `>=` is wrong.

Checking all three is necessary. Only the longest side can fail the test, but the query does not know which is longest, so testing all three is how you cover it without sorting them.

**`CASE` is an expression.** This is the idea the problem exists to teach:

```sql
CASE WHEN condition THEN 'Yes' ELSE 'No' END
```

`CASE` produces a **value**, so it belongs anywhere a value belongs: in `SELECT` to compute a column, in `WHERE` as part of a condition, in `ORDER BY` for custom sort orders, and inside an aggregate, which is how conditional aggregation worked in [Confirmation Rate](../2-basic-joins/9-confirmation-rate.md) and [Monthly Transactions I](../3-aggregate-functions/6-monthly-transactions-i.md). It is not a statement and there is no `IF` block in SQL; `CASE` is the whole of the language's branching.

Two forms exist, and the difference is worth knowing:

```sql
CASE WHEN x > 5 THEN 'big' WHEN x > 2 THEN 'medium' ELSE 'small' END  -- searched
CASE grade WHEN 'A' THEN 4 WHEN 'B' THEN 3 ELSE 0 END                 -- simple
```

The searched form takes arbitrary conditions and is what you need here. Both evaluate their branches **in order and stop at the first match**, so overlapping conditions are resolved by the order they are written, which is a feature rather than a hazard once you expect it. The `ELSE` is optional and defaults to `NULL`, which is the usual way a `CASE` surprises people: a value falling through every branch becomes `NULL` rather than an error.

---

### Walking through the example

**Row 1: 13, 15, 30.**

```text
13 + 15 = 28 > 30 ?  no
```

The first test already fails, so `No`. The other two hold (`13 + 30 > 15`, `15 + 30 > 13`), which is why all three have to be checked with `AND`: two out of three passing is still a failure.

**Row 2: 10, 20, 15.**

```text
10 + 20 = 30 > 15 ?  yes
10 + 15 = 25 > 20 ?  yes
20 + 15 = 35 > 10 ?  yes
```

All three hold, so `Yes`.

Both rows appear in the output. A query returning one row has filtered instead of labelled.

---

### The query

```sql
SELECT x, y, z,
       CASE WHEN x + y > z AND x + z > y AND y + z > x
            THEN 'Yes'
            ELSE 'No'
       END AS triangle
FROM Triangle;
```

---

### What the database actually does

A scan, evaluating an expression per row. There is no filter, no join, no grouping and no sort, so the plan is as simple as a plan gets and the cost is one pass plus three additions and three comparisons per row.

Two things worth noting beyond the plan.

**`CASE` short circuits.** Once a `WHEN` matches, later branches are not evaluated. That matters when a branch is expensive or would error, and it is the standard way to guard a division:

```sql
CASE WHEN denominator = 0 THEN NULL ELSE numerator / denominator END
```

The division is never attempted when the denominator is zero. The caveat is that the optimiser is permitted to reorder things in some engines, so this guards reliably in practice but is not a formal guarantee the way it would be in a programming language.

**Nulls fall to `ELSE`.** If any of `x`, `y` or `z` were null, every comparison would be `NULL`, the `AND` would be `NULL`, the `WHEN` would not be true, and the row would be labelled `'No'`. That is probably the wrong answer: unknown lengths should give an unknown verdict, not a negative one. The schema here forbids nulls, so it does not arise. In real data it would, and the fix is an explicit branch:

```sql
CASE WHEN x IS NULL OR y IS NULL OR z IS NULL THEN NULL
     WHEN x + y > z AND x + z > y AND y + z > x THEN 'Yes'
     ELSE 'No' END
```

This is the third distinct way `NULL` has mattered so far: it broke a filter in [Find Customer Referee](../1-select/2-find-customer-referee.md), it made the anti join work in Customer Who Visited, and here it would quietly collapse a three-valued answer into two.

---

### Remember this

`CASE` is an expression, not a statement, so it computes a value anywhere a value can go, and it is the only branching SQL has. Use it in `SELECT` when every row needs a label rather than a filter. Branches are tried in order and stop at the first match, and anything falling past every branch with no `ELSE` becomes `NULL`.
