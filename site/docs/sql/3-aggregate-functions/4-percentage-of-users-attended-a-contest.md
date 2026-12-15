---
id: 4-percentage-of-users-attended-a-contest
title: "1633. Percentage of Users Attended a Contest"
description: "A percentage of a whole that lives outside the group, and sorting on two keys"
sidebar_position: 4
sidebar_class_name: sidebar-easy
---

<span className="badge badge--success margin-bottom--md">Easy</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Aggregate Functions</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Scalar subquery</span>

**Background:** [CTEs vs subqueries](../../dbms-additional/25-cte-vs-subquery.md) · [query execution order](../../dbms-essential/6-sql-query-execution-order.md)

> **Problem Statement:** `Users` has `user_id` and `user_name`. `Register` has `contest_id` and `user_id`, keyed on both. Find the **percentage of all users** registered in each contest, rounded to 2 decimal places. Order by percentage **descending**, and by `contest_id` ascending where percentages tie.

```text
Users                      Register               Output
+---------+-----------+    +------------+-------+ +------------+------------+
| user_id | user_name |    | contest_id | user  | | contest_id | percentage |
+---------+-----------+    +------------+-------+ +------------+------------+
| 6       | Alice     |    | 215        | 6     | | 208        | 100.00     |
| 2       | Bob       |    | 209        | 2     | | 209        | 100.00     |
| 7       | Alex      |    | 208        | 2     | | 210        | 100.00     |
+---------+-----------+    | 210        | 6     | | 215        | 66.67      |
                           | 208        | 6     | | 207        | 33.33      |
                           | 210        | 2     | +------------+------------+
                           | 208        | 7     |
                           | 210        | 7     |
                           | 207        | 2     |
                           | 209        | 7     |
                           | 209        | 6     |
                           | 215        | 7     |
                           +------------+-------+
```

---

### Picture it

A class of three and a stack of sign-up sheets, one per contest. For each sheet, what share of the class signed it?

The new difficulty is that the denominator is **not in the group**. Everything aggregated so far has been computed from the rows of its own group. Here each contest's percentage needs the total number of users, which is a fact about a different table entirely and is the same for every group.

---

### How to think about it

The numerator is easy: `COUNT(*)` per contest, or more carefully `COUNT(DISTINCT user_id)`, though the composite primary key on `Register` already guarantees a user signs a contest at most once.

The denominator is a single number: how many users exist. You get it with a **scalar subquery**, a subquery returning exactly one row and one column, usable anywhere a value is:

```sql
(SELECT COUNT(*) FROM Users)
```

So:

```sql
ROUND(COUNT(*) * 100.0 / (SELECT COUNT(*) FROM Users), 2)
```

Three details in that one line are each worth more than the problem.

**`100.0` and not `100`.** In MySQL this happens to work either way, but in engines with strict integer division, `2 / 3` is `0` rather than `0.667`. Writing one operand as a decimal forces the whole expression to be evaluated in decimal. Getting a flat `0` or `100` out of a percentage calculation is almost always this. Multiplying by 100 **before** dividing also keeps precision, which is the habit worth forming.

**Why this is not a join.** Joining `Users` in to count them would multiply each register row by the number of users and the count would be nonsense. The total is a scalar, not a set to be joined to. When a number you need is a property of the whole dataset rather than of the group, a scalar subquery is the tool.

**The denominator is `Users`, not registrants.** The question asks for the percentage of all users, which includes anyone who never registered for anything. If it had asked for the share of registered users, the denominator would be `COUNT(DISTINCT user_id) FROM Register` and the answers would differ whenever somebody signed up for nothing. Reading which population a percentage is over is the part that decides whether the query is right.

**The ordering has two keys.** `ORDER BY percentage DESC, contest_id` sorts by percentage first, and uses `contest_id` only to break ties among equal percentages. Contests 208, 209 and 210 are all at 100, and they come out in id order because of the second key. Without it, their relative order would be undefined, and a grader comparing row by row would fail intermittently rather than consistently, which is the worst kind of failure to debug.

Note the sort can use the alias `percentage`, because `ORDER BY` runs after `SELECT`. The clause order from [Managers with at Least 5 Direct Reports](../2-basic-joins/8-managers-with-at-least-5-direct-reports.md), in use.

---

### Walking through the example

Three users, so every percentage is out of 3.

| contest | registrants | share |
|---|---|---|
| 207 | 2 | 1/3 = **33.33** |
| 208 | 2, 6, 7 | 3/3 = **100.00** |
| 209 | 2, 7, 6 | 3/3 = **100.00** |
| 210 | 6, 2, 7 | 3/3 = **100.00** |
| 215 | 6, 7 | 2/3 = **66.67** |

Sorted by percentage descending: the three 100s first, among themselves by id, then 215, then 207.

`1/3` is `33.333...`, which rounds to `33.33`, and `2/3` is `66.666...`, which rounds to `66.67`. Rounding goes in different directions for the two, which is just how rounding works and is worth seeing once so it does not look like an inconsistency.

---

### The query

```sql
SELECT contest_id,
       ROUND(COUNT(*) * 100.0 / (SELECT COUNT(*) FROM Users), 2) AS percentage
FROM Register
GROUP BY contest_id
ORDER BY percentage DESC, contest_id;
```

---

### What the database actually does

The scalar subquery has no reference to the outer query, which makes it **uncorrelated**. That is the important word, because it means the engine can evaluate it **once**, before the main query runs, and treat the result as a constant.

Contrast a **correlated** subquery, one mentioning a column from the outer query, which has to be re-evaluated for every outer row. That is the difference between one extra count and one count per group, and on a large table it is the difference between a fast query and an unusable one. The shape to look for:

```sql
(SELECT COUNT(*) FROM Users)                              -- uncorrelated, runs once
(SELECT COUNT(*) FROM Users u WHERE u.id = r.user_id)     -- correlated, runs per row
```

Good optimisers can sometimes rewrite a correlated subquery into a join and evaluate it once anyway, but you should not rely on it. When you see a correlated subquery in a slow query, turning it into a join or a window function is usually the fix.

The rest is a hash aggregate over `Register` and a sort of the result. The sort is over one row per contest, so it is small no matter how large `Register` grows.

---

### Remember this

A total that is the same for every group is a scalar subquery, evaluated once, not a join. Multiply by `100.0` before dividing, so the arithmetic is decimal rather than integer and no precision is lost. Give `ORDER BY` a tiebreaker whenever the first key can repeat, or the order among ties is undefined.
