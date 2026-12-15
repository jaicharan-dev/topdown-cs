---
id: 6-last-person-to-fit-in-the-bus
title: "1204. Last Person to Fit in the Bus"
description: "A running total with a window frame, which is what the frame clause is actually for"
sidebar_position: 6
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Advanced Select and Joins</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Running total</span>

**Background:** [LAG, LEAD and frames](../0-essentials/3-lag-lead-and-frames.md) · [ROW_NUMBER vs RANK vs DENSE_RANK](../../dbms-additional/23-rank-vs-dense-rank-vs-row-number.md) · [CTEs vs subqueries](../../dbms-additional/25-cte-vs-subquery.md)

> **Problem Statement:** `Queue` has `person_id`, `person_name`, `weight` and `turn`, where `turn` is unique and gives the boarding order. The bus holds **1000 kg**. Find the `person_name` of the **last person who can board** without exceeding the limit.

```text
Input:                                      Output:
+-----------+-------------+--------+------+ +-------------+
| person_id | person_name | weight | turn | | person_name |
+-----------+-------------+--------+------+ +-------------+
| 5         | Alice       | 250    | 1    | | John Cena   |
| 4         | Bob         | 175    | 5    | +-------------+
| 3         | Alex        | 350    | 2    |
| 6         | John Cena   | 400    | 3    |
| 1         | Winston     | 500    | 6    |
| 2         | Marie       | 200    | 4    |
+-----------+-------------+--------+------+
```

---

### Picture it

A queue boarding a bus with a weight limit. People board in turn order, and you want the last one who gets on before the next person would tip it over the limit.

The number that decides this is the **cumulative weight so far**, which is a running total. SQL before window functions had no good way to express one, and this problem is the clearest demonstration of what they added.

---

### How to think about it

A running total is a sum over **every row up to and including this one**, in a defined order:

```sql
SUM(weight) OVER (ORDER BY turn) AS cumulative
```

Then the answer is the last person whose cumulative weight is at most 1000:

```sql
WHERE cumulative <= 1000
ORDER BY turn DESC
LIMIT 1
```

Two things about that `SUM OVER` are worth being precise about.

**It is ordered, which changes what it means.** A window function with `ORDER BY` and no explicit frame defaults to `RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`, meaning everything from the start of the partition to here. That default is what makes it a running total. Remove the `ORDER BY` and the same expression becomes `SUM(weight) OVER ()`, the grand total repeated on every row, which is a different and also useful thing. **The `ORDER BY` inside `OVER` is not about presentation; it defines what the function sees.**

**The default frame is `RANGE`, not `ROWS`, and they differ on ties.** `RANGE` includes every row with the same `ORDER BY` value as the current one, so tied rows all get the same total. `ROWS` counts physical rows and stops at the current one. `turn` is unique here so they agree, but when the ordering column can repeat, `RANGE` quietly includes rows you may not have meant to include. Writing the frame explicitly is the safer habit:

```sql
SUM(weight) OVER (ORDER BY turn ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)
```

**Why the greedy reading is correct.** The boarding order is fixed, so this is not a knapsack problem where you choose who boards. Once someone would exceed the limit, nobody after them can board either, because the total only grows. That means the qualifying people form a prefix of the queue, and the answer is simply its last element. If weights could be negative the reasoning would break, and weights cannot be negative.

---

### Walking through the example

Sorted by `turn`:

| turn | name | weight | cumulative | fits? |
|---|---|---|---|---|
| 1 | Alice | 250 | 250 | yes |
| 2 | Alex | 350 | 600 | yes |
| 3 | John Cena | 400 | **1000** | **yes**, exactly |
| 4 | Marie | 200 | 1200 | no |
| 5 | Bob | 175 | 1375 | no |
| 6 | Winston | 500 | 1875 | no |

John Cena brings the total to exactly 1000. The limit is "cannot exceed", so exactly 1000 is allowed and `<=` is correct. With `<` the answer would be Alex, and the example is built to catch precisely that.

Note the input rows are not in turn order, which is the other thing being tested. The cumulative sum must follow `turn`, not the order the rows happen to sit in. This is the point from [Not Boring Movies](../3-aggregate-functions/1-not-boring-movies.md) about unordered results, now mattering for correctness rather than presentation: a running total computed in the wrong order is meaningless.

---

### The query

```sql
SELECT person_name
FROM (
  SELECT person_name, turn,
         SUM(weight) OVER (ORDER BY turn
                           ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)
           AS cumulative
  FROM Queue
) t
WHERE cumulative <= 1000
ORDER BY turn DESC
LIMIT 1;
```

---

### What the database actually does

Sort by `turn`, then one pass maintaining a running sum and emitting it per row, then filter and take the last.

The pre-window alternative shows what was gained. A correlated subquery summing everyone ahead of each person:

```sql
SELECT person_name FROM Queue q1
WHERE (SELECT SUM(weight) FROM Queue q2 WHERE q2.turn <= q1.turn) <= 1000
ORDER BY q1.turn DESC LIMIT 1;
```

This is correct and it is **quadratic**: for each of n people it sums up to n rows, so a thousand-person queue does around half a million additions where the window version does a thousand. That is the difference window functions made, and it is why a correlated subquery referencing the outer row's position is a reliable signal that a window function belongs there.

On frames more generally, since this is the first place one matters. The frame decides which rows the function sees relative to the current one:

```sql
ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW   -- running total
ROWS BETWEEN 6 PRECEDING AND CURRENT ROW           -- 7 row moving window
ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING  -- the whole partition
```

A seven day moving average is the second of those, and it is the most common thing people reach for after running totals.

---

### Remember this

`SUM(x) OVER (ORDER BY k)` is a running total, because an ordered window defaults to everything from the start up to the current row. Write the frame explicitly as `ROWS`, since the default is `RANGE` and the two differ whenever the ordering column has ties. A correlated subquery that aggregates over "all rows before this one" is a quadratic version of a window function.
