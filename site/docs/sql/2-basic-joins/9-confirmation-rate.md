---
id: 9-confirmation-rate
title: "1934. Confirmation Rate"
description: "Averaging a condition to get a rate, and the users with nothing to average"
sidebar_position: 9
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Basic Joins</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Conditional aggregation</span>

**Background:** [NULL and three-valued logic](../0-essentials/1-null-and-three-valued-logic.md) · [SQL join types](../../dbms-essential/5-sql-join-types.md) · [WHERE vs HAVING](../../dbms-essential/4-where-vs-having.md)

> **Problem Statement:** `Signups` has `user_id` and `time_stamp`. `Confirmations` has `user_id`, `time_stamp` and `action`, which is `'confirmed'` or `'timeout'`. The **confirmation rate** of a user is the number of confirmed messages divided by the total number of requested messages, rounded to 2 decimal places. A user who requested no messages has a rate of **0**. Return `user_id` and `confirmation_rate`.

```text
Signups                     Confirmations                      Output
+---------+------------+    +---------+------------+-----------+ +----+------+
| user_id | time_stamp |    | user_id | time_stamp | action    | | id | rate |
+---------+------------+    +---------+------------+-----------+ +----+------+
| 3       | 2020-03-21 |    | 3       | 2021-01-06 | timeout   | | 6  | 0.00 |
| 7       | 2020-01-04 |    | 3       | 2021-07-14 | timeout   | | 3  | 0.00 |
| 2       | 2020-07-24 |    | 7       | 2021-06-12 | timeout   | | 7  | 0.67 |
| 6       | 2020-12-09 |    | 7       | 2021-06-13 | confirmed | | 2  | 1.00 |
+---------+------------+    | 7       | 2021-06-14 | confirmed | +----+------+
                            | 2       | 2021-01-22 | confirmed |
                            | 2       | 2021-02-28 | confirmed |
                            +---------+------------+-----------+
```

---

### Picture it

A sign-up book and a log of verification messages. Some messages were confirmed, some timed out, and some people never had one sent at all.

For each person you want the fraction confirmed. The two hard parts are expressing "fraction of rows satisfying a condition" in SQL, and deciding what that fraction means for somebody with no rows.

---

### How to think about it

**Everyone in `Signups` must appear**, including user 6 who has no confirmation rows, so it is a `LEFT JOIN` with `Signups` on the left. This is the same shape as [Employee Bonus](../2-basic-joins/6-employee-bonus.md), and as there the unmatched rows need care at the end.

Now the rate. A rate is confirmed divided by total, and there is a neat way to write it:

```sql
AVG(action = 'confirmed')
```

The comparison yields 1 when true and 0 when false, and the average of a column of ones and zeros **is** the proportion of ones. Three rows reading 0, 1, 1 average to 0.667, which is the fraction confirmed. No division, no second count.

That form relies on MySQL treating a boolean as 1 or 0. The portable version says the same thing explicitly, and is the one to prefer because it works everywhere:

```sql
AVG(CASE WHEN action = 'confirmed' THEN 1 ELSE 0 END)
```

This is **conditional aggregation**, the same tool used in [Average Time of Process per Machine](../2-basic-joins/5-average-time-of-process-per-machine.md), in its other common form: there a `CASE` picked out a value, here it turns a condition into a number so an aggregate can work on it. Once it is familiar, counts and sums of subsets stop needing subqueries:

```sql
COUNT(CASE WHEN action = 'confirmed' THEN 1 END)   -- count of confirmed
SUM(CASE WHEN action = 'timeout' THEN 1 ELSE 0 END) -- count of timeouts
```

Now user 6. After the `LEFT JOIN` they have one row with `action = NULL`, and the `CASE` sends that down the `ELSE`, giving 0. So `AVG` over their single row is 0, which is the answer the question wants. **Here the outer join's null happens to produce the right number on its own**, which is a pleasant accident rather than a rule, and it is worth checking rather than assuming.

Be careful with the alternative shape:

```sql
AVG(CASE WHEN action = 'confirmed' THEN 1 ELSE 0 END)        -- user 6 -> 0.00, correct
AVG(CASE WHEN action = 'confirmed' THEN 1 WHEN action = 'timeout' THEN 0 END)  -- user 6 -> NULL
```

The second has no branch matching a null action, so the `CASE` returns `NULL`, and `AVG` **ignores nulls**: with nothing left to average it returns `NULL` rather than 0. That would need an `IFNULL` around the whole thing to fix. The difference between these two lines is one `ELSE`, and it is the difference between `0.00` and `null` in the output.

That aggregates skip nulls is the rule underneath both this and the `COUNT(*)` against `COUNT(column)` distinction from [Students and Examinations](../2-basic-joins/7-students-and-examinations.md). It is the single most useful thing to know about aggregate functions.

---

### Walking through the example

| user | confirmation rows | confirmed | total | rate |
|---|---|---|---|---|
| 3 | timeout, timeout | 0 | 2 | 0.00 |
| 7 | timeout, confirmed, confirmed | 2 | 3 | 0.67 |
| 2 | confirmed, confirmed | 2 | 2 | 1.00 |
| 6 | none | 0 | 0 | **0.00** |

User 3 is the reminder that a rate of zero and no rate at all are different situations reaching the same number by different routes. User 3 has two rows, both timeouts, so the average of `0, 0` is 0. User 6 has no rows of their own and one manufactured by the `LEFT JOIN`, whose null action takes the `ELSE` branch, so the average of a single `0` is also 0.

User 7's `0.67` is `2/3` rounded, which is the rounding mattering: unrounded it is `0.6666...`, and the expected answer is to two places.

---

### The query

```sql
SELECT s.user_id,
       ROUND(AVG(CASE WHEN c.action = 'confirmed' THEN 1 ELSE 0 END), 2)
         AS confirmation_rate
FROM Signups s
LEFT JOIN Confirmations c
  ON s.user_id = c.user_id
GROUP BY s.user_id;
```

---

### What the database actually does

Outer join, group by user, average a computed column, round.

`ROUND(x, 2)` matters for presentation and the expected answer needs it, but notice what it does **not** do: it does not make the arithmetic exact. `AVG` on integers returns a decimal or double depending on the engine, and two thirds is not representable in binary floating point, so the stored value is a hair off `0.666...` before rounding. For a rate displayed to two places that is harmless. For money it would not be, which is the `DECIMAL` point from Average Time of Process per Machine again.

Worth noting what this query avoids. The obvious alternative is two subqueries per user, one counting confirmations and one counting total, divided:

```sql
SELECT user_id,
  (SELECT COUNT(*) FROM Confirmations c WHERE c.user_id = s.user_id AND action='confirmed')
  / (SELECT COUNT(*) FROM Confirmations c WHERE c.user_id = s.user_id)
FROM Signups s;
```

That reads the `Confirmations` table twice per user, and it divides by zero for user 6. (SQL returns `NULL` for division by zero rather than raising, in MySQL, so it would quietly give the wrong answer rather than an error.) The conditional aggregation version reads everything once and has no division at all. **When you find yourself writing a correlated subquery per user, there is usually a `CASE` inside an aggregate that does it in one pass.**

---

### Remember this

`AVG(CASE WHEN condition THEN 1 ELSE 0 END)` is the proportion of rows meeting a condition, in one pass and with no division. Keep the `ELSE 0`, because aggregates ignore nulls and `AVG` over nothing but nulls returns `NULL` rather than zero. An outer join's null rows flow into that `CASE`, so check what number they end up contributing.
