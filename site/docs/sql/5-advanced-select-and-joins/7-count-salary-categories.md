---
id: 7-count-salary-categories
title: "1907. Count Salary Categories"
description: "Reporting a category that has no rows, which no GROUP BY can do"
sidebar_position: 7
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Advanced Select and Joins</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">UNION ALL</span>

**Background:** [UNION, INTERSECT and EXCEPT](../0-essentials/4-set-operators.md) · [CTEs vs subqueries](../../dbms-additional/25-cte-vs-subquery.md) · [WHERE vs HAVING](../../dbms-essential/4-where-vs-having.md)

> **Problem Statement:** `Accounts` has `account_id` and `income`. Count the accounts in each salary category: **Low Salary** below 20000, **Average Salary** from 20000 to 50000 inclusive, and **High Salary** above 50000. Return **all three categories**, including those with no accounts.

```text
Input:                    Output:
+------------+--------+   +----------------+----------------+
| account_id | income |   | category       | accounts_count |
+------------+--------+   +----------------+----------------+
| 3          | 108939 |   | Low Salary     | 1              |
| 2          | 12747  |   | Average Salary | 0              |
| 8          | 87709  |   | High Salary    | 3              |
| 6          | 91796  |   +----------------+----------------+
+------------+--------+
```

---

### Picture it

Three buckets to fill from one column. The difficulty is in the output: **Average Salary** has zero accounts and must still appear with a count of 0.

This is the limitation flagged in [Find Followers Count](../4-sorting-and-grouping/5-find-followers-count.md) and [User Activity for the Past 30 Days I](../4-sorting-and-grouping/2-user-activity-for-the-past-30-days-i.md), now as the entire problem: a `GROUP BY` can only produce groups the data contains. No account falls in the middle band, so no such group exists, and no amount of grouping will invent it.

---

### How to think about it

The obvious attempt gets two rows out of three:

```sql
SELECT CASE WHEN income < 20000 THEN 'Low Salary'
            WHEN income <= 50000 THEN 'Average Salary'
            ELSE 'High Salary' END AS category,
       COUNT(*) AS accounts_count
FROM Accounts GROUP BY category;     -- misses Average Salary entirely
```

The `CASE` is right and the grouping is right. The result is still wrong, because nothing in the data maps to the middle category.

So **the three categories have to come from somewhere other than the data.** Two ways.

**`UNION ALL` of three counting queries.** Each branch names its category as a literal and counts its own condition:

```sql
SELECT 'Low Salary' AS category, COUNT(*) AS accounts_count
FROM Accounts WHERE income < 20000
UNION ALL
SELECT 'Average Salary', COUNT(*) FROM Accounts WHERE income BETWEEN 20000 AND 50000
UNION ALL
SELECT 'High Salary', COUNT(*) FROM Accounts WHERE income > 50000;
```

The reason this works is the rule from [Biggest Single Number](../4-sorting-and-grouping/6-biggest-single-number.md): **`COUNT(*)` with no `GROUP BY` always returns exactly one row**, and zero when nothing matched. Each branch therefore produces its row regardless, and the category label is a constant rather than something derived from a row. Three branches, three rows, guaranteed.

**A list of categories, left joined.** Manufacture the three rows, then attach the counts:

```sql
SELECT c.category, COUNT(a.account_id) AS accounts_count
FROM (SELECT 'Low Salary' AS category
      UNION ALL SELECT 'Average Salary'
      UNION ALL SELECT 'High Salary') c
LEFT JOIN Accounts a
  ON (c.category = 'Low Salary'     AND a.income < 20000)
  OR (c.category = 'Average Salary' AND a.income BETWEEN 20000 AND 50000)
  OR (c.category = 'High Salary'    AND a.income > 50000)
GROUP BY c.category;
```

Same idea as [Students and Examinations](../2-basic-joins/7-students-and-examinations.md): build the complete set of output rows first, then left join the data onto it, and `COUNT(column)` rather than `COUNT(*)` so an unmatched category counts 0.

The first is clearer and faster here. The second is the one that generalises, because when the categories live in a real table rather than in the query text, the left join is all you need and the `UNION ALL` version would have to be rewritten every time somebody adds a band.

**The boundaries.** "Below 20000" is `< 20000`. "Between 20000 and 50000 inclusive" is `>= 20000 AND <= 50000`, which `BETWEEN` gives you. "Above 50000" is `> 50000`. The three are contiguous and non-overlapping, so every account lands in exactly one. Worth checking that explicitly: a gap loses accounts and an overlap counts them twice, and neither shows up as an error. Summing the three counts and comparing to `COUNT(*)` of the table is the quick way to confirm it.

---

### Walking through the example

| account | income | category |
|---|---|---|
| 2 | 12,747 | Low Salary |
| 3 | 108,939 | High Salary |
| 8 | 87,709 | High Salary |
| 6 | 91,796 | High Salary |

So Low is 1, Average is 0, High is 3.

Average Salary is the row that matters. No account earns between 20000 and 50000, so the data contains nothing that maps to that bucket, and a plain `GROUP BY` produces two rows rather than three. The incomes are clustered deliberately: one just under the low threshold at 12,747, and three well above the high one, leaving the middle band empty.

---

### The query

```sql
SELECT 'Low Salary' AS category,
       COUNT(*) AS accounts_count
FROM Accounts WHERE income < 20000

UNION ALL

SELECT 'Average Salary',
       COUNT(*)
FROM Accounts WHERE income BETWEEN 20000 AND 50000

UNION ALL

SELECT 'High Salary',
       COUNT(*)
FROM Accounts WHERE income > 50000;
```

---

### What the database actually does

Three scans of `Accounts`, each counting a filtered subset, concatenated. `UNION ALL` rather than `UNION` because the three categories are distinct by construction and there is nothing to deduplicate, so paying for a deduplication pass would be waste. Same reasoning as [Primary Department for Each Employee](../5-advanced-select-and-joins/2-primary-department-for-each-employee.md).

Three scans is the cost of this shape. One pass is possible with conditional aggregation:

```sql
SELECT SUM(income < 20000) AS low,
       SUM(income BETWEEN 20000 AND 50000) AS average,
       SUM(income > 50000) AS high
FROM Accounts;
```

That reads the table once and always returns one row with all three numbers. It is strictly better on cost, and it produces the answer **across columns instead of down rows**, which is not the shape the question asks for. Turning columns into rows is called unpivoting and SQL has no neat way to do it, which is why the `UNION ALL` version wins despite reading the table three times.

That tension is worth recognising generally: **the fastest way to compute several counts is usually one pass producing one wide row, and the shape people want is usually several narrow rows.** Which one you write depends on who is reading the result. A dashboard wants the wide row; a report wants the tall one.

---

### Remember this

A `GROUP BY` cannot produce a category with no rows, so the categories must come from the query or a lookup table and the data must be joined onto them. An aggregate with no `GROUP BY` always returns one row, which is what makes the `UNION ALL` of three counting queries reliable. Check that your boundary conditions are contiguous and non-overlapping, since a gap or an overlap is silent.
