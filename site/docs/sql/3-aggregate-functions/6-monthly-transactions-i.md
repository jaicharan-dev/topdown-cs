---
id: 6-monthly-transactions-i
title: "1193. Monthly Transactions I"
description: "Grouping by a derived value, and four aggregates where two of them are conditional"
sidebar_position: 6
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Aggregate Functions</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Date grouping</span>

**Background:** [dates and times](../0-essentials/5-dates-and-times.md) · [sargability](../0-essentials/6-sargability.md) · [WHERE vs HAVING](../../dbms-essential/4-where-vs-having.md)

> **Problem Statement:** `Transactions` has `id`, `country`, `state` (`'approved'` or `'declined'`), `amount` and `trans_date`. For each **month and country**, report the number of transactions, their total amount, the number of **approved** ones, and the total amount of the approved ones.

```text
Input:                                           Output:
+----+---------+----------+--------+------------+ +---------+---------+-------+----------+-------+
| id | country | state    | amount | trans_date | | month   | country | trans | approved | app_amt|
+----+---------+----------+--------+------------+ +---------+---------+-------+----------+-------+
| 121| US      | approved | 1000   | 2018-12-18 | | 2018-12 | US      | 1     | 1        | 1000  |
| 122| US      | declined | 2000   | 2018-12-19 | | 2019-01 | US      | 2     | 1        | 5000  |
| 123| US      | approved | 2000   | 2019-01-01 | | 2019-01 | DE      | 1     | 1        | 2000  |
| 124| DE      | approved | 2000   | 2019-01-07 | +---------+---------+-------+----------+-------+
+----+---------+----------+--------+------------+
                                                   (2018-12 US also has trans_count 2,
                                                    approved_count 1: see the walkthrough)
```

---

### Picture it

A payments report. Every row is an attempted transaction, some of which the bank approved and some of which it refused. Management wants a monthly table per country: how many were tried, how much they came to, how many went through, and how much actually got taken.

Everything here you have met. What is new is **grouping by something that is not a column**, and doing four aggregates at once where two are restricted to a subset.

---

### How to think about it

**The grouping key is derived.** There is no month column; there is a date. A month is the first seven characters of an ISO date, and the clean way to say so is a date formatting function:

```sql
DATE_FORMAT(trans_date, '%Y-%m')      -- MySQL, gives '2018-12'
TO_CHAR(trans_date, 'YYYY-MM')        -- PostgreSQL / Oracle
FORMAT(trans_date, 'yyyy-MM')         -- SQL Server
```

You can group by any expression, not only a column. The engine computes it per row and groups on the result.

Two ways to go wrong here. `MONTH(trans_date)` alone returns `12`, which merges December 2018 with December 2019: a **month** in this question means a year and a month together. And grouping by month without the country, or the other way round, gives a different report; the question wants one row per combination, so both go in the `GROUP BY`. **Grouping by two columns means one group per distinct pair**, not one group per column.

**Four aggregates, two of them conditional.** Counting and summing everything is plain:

```sql
COUNT(*)      AS trans_count
SUM(amount)   AS trans_total_amount
```

Restricting to approved is the `CASE` pattern again, in its two forms:

```sql
SUM(CASE WHEN state = 'approved' THEN 1 ELSE 0 END)       AS approved_count
SUM(CASE WHEN state = 'approved' THEN amount ELSE 0 END)  AS approved_total_amount
```

Think of `CASE` inside an aggregate as a **filter that only applies to that one aggregate**. The group still contains every transaction; the `CASE` decides which of them contribute to this particular number. A `WHERE state = 'approved'` cannot do this, because it would remove the declined rows from the group entirely and break the first two columns.

That is the real lesson of this problem: when one output needs all the rows and another needs a subset, the subset is expressed in the aggregate, not in `WHERE`.

A neater form of the same thing, for counting:

```sql
COUNT(CASE WHEN state = 'approved' THEN 1 END)   -- no ELSE: nulls are skipped by COUNT
```

Here the missing `ELSE` is correct, because `COUNT` of a column ignores nulls, so the non-approved rows contribute nothing. Compare [Confirmation Rate](../2-basic-joins/9-confirmation-rate.md), where a missing `ELSE` inside `AVG` was a bug. The difference is what the aggregate does with the nulls: `COUNT` skipping them gives the right count, while `AVG` skipping them shrinks the denominator. Standard SQL also offers `COUNT(*) FILTER (WHERE state = 'approved')`, which says it most plainly, though MySQL does not support it.

---

### Walking through the example

The four rows group into three pairs of (month, country):

**2018-12, US** has transactions 121 (approved, 1000) and 122 (declined, 2000).

```text
trans_count          = 2
trans_total_amount   = 1000 + 2000 = 3000
approved_count       = 1
approved_total_amount = 1000
```

This is the row that shows why the `CASE` is needed. The group has two rows, and two of the four numbers must see both while the other two must see only one.

**2019-01, US** has transaction 123, approved, 2000. All four numbers: 1, 2000, 1, 2000.

**2019-01, DE** has transaction 124, approved, 2000. Same: 1, 2000, 1, 2000.

A group where every transaction is approved makes the approved columns equal to the totals, which is correct and is exactly why the December row is the one to check your query against.

---

### The query

```sql
SELECT DATE_FORMAT(trans_date, '%Y-%m') AS month,
       country,
       COUNT(*) AS trans_count,
       SUM(CASE WHEN state = 'approved' THEN 1 ELSE 0 END) AS approved_count,
       SUM(amount) AS trans_total_amount,
       SUM(CASE WHEN state = 'approved' THEN amount ELSE 0 END) AS approved_total_amount
FROM Transactions
GROUP BY month, country;
```

MySQL allows `GROUP BY month` using the `SELECT` alias, which is an extension rather than standard SQL. Portable code repeats the expression, or wraps the whole thing in a subquery that computes `month` once.

---

### What the database actually does

One pass, one hash table keyed by the `(month, country)` pair, each entry carrying four running totals. Four aggregates cost four counters per group, not four passes over the data.

The notable cost is that **grouping by a function of a column cannot use an index on that column**. This is non-sargability again, now applying to `GROUP BY` rather than `WHERE`: an index on `trans_date` orders rows by date, which would let the engine group by date without sorting, but it cannot group by `DATE_FORMAT(trans_date, ...)` the same way, because the index does not store that value.

In practice a monthly report over a large table is handled one of two ways: a **generated column** holding the month, indexed, as in [Invalid Tweets](../1-select/5-invalid-tweets.md); or a `WHERE` restricting to a date range so that only the relevant slice is scanned, which is what a real reporting query would do rather than aggregating all history every time.

One more trap, for when you write this against real data. If `trans_date` is a `DATETIME` rather than a `DATE`, grouping by the raw column would give one group per second, and even `DATE(trans_date)` gives one per day. The formatting function is what collapses it to the granularity you want, and picking the wrong granularity produces a correct query answering a question nobody asked.

---

### Remember this

You can group by any expression, so a month is `DATE_FORMAT(date, '%Y-%m')` and not `MONTH(date)`, which would merge the same month across different years. Grouping by two columns gives one group per distinct pair. When one output needs every row of the group and another needs a subset, put the condition inside the aggregate with `CASE`, never in `WHERE`.
