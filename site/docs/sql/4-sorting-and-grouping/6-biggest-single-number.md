---
id: 6-biggest-single-number
title: "619. Biggest Single Number"
description: "An aggregate over no rows, and the difference between no answer and an empty answer"
sidebar_position: 6
sidebar_class_name: sidebar-easy
---

<span className="badge badge--success margin-bottom--md">Easy</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Sorting and Grouping</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">NULL</span>

**Background:** [NULL and three-valued logic](../0-essentials/1-null-and-three-valued-logic.md) · [window functions](../0-essentials/2-window-functions.md) · [WHERE vs HAVING](../../dbms-essential/4-where-vs-having.md)

> **Problem Statement:** `MyNumbers` has a single column `num`, with duplicates. A **single number** is one that appears exactly once. Find the **largest single number**. If there is none, report `null`.

```text
Input:             Output:        Second case:        Output:
+-----+            +-----+        +-----+             +-----+
| num |            | num |        | num |             | num |
+-----+            +-----+        +-----+             +-----+
| 8   |            | 6   |        | 8   |             | null|
| 8   |            +-----+        | 8   |             +-----+
| 3   |                           | 7   |
| 3   |                           | 7   |
| 1   |                           | 3   |
| 4   |                           | 3   |
| 5   |                           | 3   |
| 6   |                           +-----+
+-----+
```

---

### Picture it

A bag of numbered tiles. Some numbers appear several times, some exactly once. Among the ones appearing exactly once, take the largest.

The first half is `GROUP BY` and `HAVING`, which you can already do. The second half is the `null` case, and that is the reason this problem exists: a query returning **no rows** and a query returning **one row containing null** are different things, and the grader wants the second.

---

### How to think about it

**Find the singles.** Group by the value and keep the groups of size one:

```sql
SELECT num FROM MyNumbers GROUP BY num HAVING COUNT(*) = 1
```

Note the group key is `num` itself. Grouping by a value rather than by an id feels odd the first time and is completely ordinary: a group is a set of rows sharing a key, and the key can be any expression.

**Take the largest.** The obvious move is `ORDER BY num DESC LIMIT 1`:

```sql
SELECT num FROM MyNumbers GROUP BY num HAVING COUNT(*) = 1
ORDER BY num DESC LIMIT 1;      -- right answer in case 1, wrong shape in case 2
```

In the second example no number is single, so this returns **zero rows**. The expected answer is one row containing `null`. Zero rows and a null are not the same result, and a grader comparing result sets rejects it.

**Why `MAX` fixes it, and this is the idea worth keeping.** Wrap the whole thing and take the maximum:

```sql
SELECT MAX(num) AS num FROM (
  SELECT num FROM MyNumbers GROUP BY num HAVING COUNT(*) = 1
) t;
```

An aggregate with **no `GROUP BY`** always returns exactly one row, even when its input is empty. `MAX` over nothing is `NULL`, `SUM` over nothing is `NULL`, and `COUNT` over nothing is `0`. So the outer query produces one row no matter what, which is precisely the required behaviour.

That contrast is worth memorising, because it is behind a whole family of surprises:

| | empty input |
|---|---|
| `SELECT MAX(x) FROM t` | one row, `NULL` |
| `SELECT MAX(x) FROM t GROUP BY y` | **zero rows** |
| `SELECT COUNT(*) FROM t` | one row, `0` |

Adding a `GROUP BY` changes the number of rows returned for an empty input from one to none, because with no rows there are no groups to report. The difference between "the answer is nothing" and "there is no answer" is exactly this.

---

### Walking through the example

**First case.** Counting each value: 8 twice, 3 twice, 1 once, 4 once, 5 once, 6 once. The singles are `{1, 4, 5, 6}` and the largest is **6**.

**Second case.** 8 twice, 7 twice, 3 three times. No value appears exactly once, so the inner query returns nothing, and `MAX` over nothing is `NULL`. One row, containing null.

The two cases together are the whole test. Any solution handling only the first is the `LIMIT 1` version, and it is the natural thing to write.

---

### The query

```sql
SELECT MAX(num) AS num
FROM (
  SELECT num
  FROM MyNumbers
  GROUP BY num
  HAVING COUNT(*) = 1
) t;
```

---

### What the database actually does

Group the table by value, filter to the groups of size one, then take the maximum of what is left.

The subquery is required by syntax rather than by the plan. You cannot write `MAX` of a `HAVING`-filtered aggregate in one level, because `MAX(num)` at the outer level would be computed over the groups rather than after filtering them. Most optimisers flatten the two levels into a single aggregation plus a filter, so the nesting costs nothing at run time.

Worth knowing the window-function alternative, which does it in one level:

```sql
SELECT MAX(num) AS num FROM (
  SELECT num, COUNT(*) OVER (PARTITION BY num) AS c FROM MyNumbers
) t WHERE c = 1;
```

`COUNT(*) OVER (PARTITION BY num)` attaches each value's total count **to every row** without collapsing them, which is the defining difference between a window function and an aggregate: the aggregate reduces the rows, the window function annotates them. It is more work here than the `GROUP BY`, and it is the right tool whenever you need both the detail rows and a group-level number at once.

On indexing: an index on `num` orders the values, so the engine can walk it counting runs of equal values, with no hash table. It could in principle also walk the index **backwards** and stop at the first single value it finds, which would be sublinear, though no engine recognises this particular shape well enough to do that.

---

### Remember this

An aggregate with no `GROUP BY` always returns exactly one row, holding `NULL` when the input is empty; add a `GROUP BY` and an empty input returns no rows at all. That is the difference between the required `null` and a wrong empty result, and it is why `MAX` of a subquery beats `ORDER BY ... LIMIT 1` here. `COUNT` over nothing is `0`, not `NULL`.
