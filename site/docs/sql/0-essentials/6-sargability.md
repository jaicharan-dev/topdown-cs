---
id: 6-sargability
title: "Sargability: Why Your Index Is Not Being Used"
description: "An index is a sorted list, and the moment you wrap the column in anything the sort order stops applying, which is the whole of this topic"

sidebar_position: 6
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">SQL Essentials</span>

> **Interview Question:** "What does *sargable* mean? Why does applying a function to a column prevent the index being used? Give some non-sargable predicates and how you would rewrite them."

---

### Picture it

A printed phone book, sorted by surname.

**"Find Mehta."** You open it near the middle, see you are in the Ns, go back a little, and land on Mehta in a few seconds. You never look at most of the book. That is an index seek, and it works entirely because the book is **sorted by the thing you are asking about**.

**"Find everyone whose surname has exactly seven letters."** The sorting is now worthless. Seven-letter surnames are scattered from Aggarwal to Varghese, and there is no shortcut: you read every page. That is a full scan.

Notice what changed. In the second question you did not ask about the surname. You asked about **a function of the surname**, its length, and the book is not sorted by that. The data is right there, and the one property that made the book fast no longer applies.

A **sargable** predicate is one the engine can use to seek an index. The word is an old contraction of Search ARGument ABLE, and the test is simple: **is the indexed column sitting there by itself on one side of the comparison?** If it is wrapped in a function, involved in arithmetic, or being converted to another type, the answer is no, and your index might as well not exist.

---

### The proper terms

#### Why wrapping the column breaks it

An index is a sorted structure, typically a B+ tree. Its usefulness rests on one property: if you know the value you want, the sort order tells you where to look and what to skip.

When the predicate is `WHERE LENGTH(name) = 7`, the engine holds an index sorted by `name` and a condition about `LENGTH(name)`. It has no way to translate the second into a range of the first. It cannot reason about what your function does. The only honest plan left is to read every row, compute `LENGTH` for each, and test it.

The same logic covers every case below. In each one the question is: *could the engine turn this into "look between here and here" in a list sorted by the raw column?*

#### The catalogue

**Function on the column.**

```sql
WHERE YEAR(created_at) = 2025                 -- scan
WHERE UPPER(email) = 'A@B.COM'                -- scan
WHERE DATE(created_at) = '2025-06-01'         -- scan
```

**Arithmetic on the column.**

```sql
WHERE salary * 12 > 600000                    -- scan
WHERE price - discount > 100                  -- scan, and no single index can help
```

Move the arithmetic to the constant side. The engine will not do this for you in general, because for some types it would change the result.

```sql
WHERE salary > 50000                          -- seek
```

**A leading wildcard.**

```sql
WHERE name LIKE '%mehta'                      -- scan
WHERE name LIKE 'mehta%'                      -- seek
```

This one maps perfectly onto the phone book. A trailing wildcard is a prefix, and a prefix is exactly what a sorted list is good at. A leading wildcard asks about the end of the string, and the book is not sorted by endings. If you genuinely need suffix search, the fix is a different structure: a full text index, a trigram index in PostgreSQL, or a second column storing the reversed string with its own index.

**Implicit type conversion.** The quiet one.

```sql
-- user_id is an INT, the parameter arrives as a string
WHERE user_id = '123'                         -- usually fine, string converts to int

-- phone is VARCHAR, the parameter is a number
WHERE phone = 9876543210                      -- scan
```

When the types differ, one side must be converted, and the rules decide which. If the **column** is the side that gets converted, the predicate becomes a function on the column and the index is lost. MySQL converts strings to numbers when comparing against a numeric, so comparing a `VARCHAR` column to a number converts the whole column. The same hazard appears with mismatched character sets or collations in a join condition.

This is nasty precisely because the query looks clean and the query plan is the only place the problem is visible.

**`OR` across different columns.**

```sql
WHERE customer_id = 7 OR promo_code = 'X'
```

Each side is individually sargable, and together they may not be, because no single index covers both. Planners often handle this with an index merge, reading both indexes and combining. When they do not, splitting into two queries joined by `UNION` lets each branch seek its own index.

**Column compared to column.**

```sql
WHERE price > cost                            -- no index helps
```

An index orders one column. A condition relating two columns on the same row is not a range in either. If this is a hot path, some engines allow an index on the computed expression, or you store the difference as a column and index that.

**Negation.**

```sql
WHERE status <> 'active'                      -- usually a scan
WHERE status NOT IN ('a', 'b')
```

Not strictly non-sargable, but almost always useless in practice. A seek narrows to a small contiguous range; a negation asks for everything *except* a range, which is most of the table. When most of the table qualifies, a scan is genuinely the cheaper plan and the optimiser is right to choose it.

#### The rewrites

| non-sargable | sargable |
|---|---|
| `YEAR(d) = 2025` | `d >= '2025-01-01' AND d < '2026-01-01'` |
| `DATE(d) = '2025-06-01'` | `d >= '2025-06-01' AND d < '2025-06-02'` |
| `salary * 12 > 600000` | `salary > 50000` |
| `UPPER(email) = 'A@B.COM'` | store lowercase, or use a case-insensitive collation, or index the expression |
| `name LIKE '%x'` | full text, trigram, or a reversed-column index |
| `phone = 9876543210` | `phone = '9876543210'`, matching the column's type |
| `col1 = 1 OR col2 = 2` | two queries with `UNION`, when the planner will not merge |

The pattern in every row is the same: get the column alone on one side, and express the condition as a **range** over its raw values.

#### When it does not matter

Sargability is about avoiding a scan, and a scan is not always bad.

On a small table a scan is faster than an index lookup, because the whole thing is one or two pages in memory and the index adds indirection. Planners know this and will ignore a perfectly good index on a thousand-row table.

It also stops mattering when the predicate matches most of the rows. Seeking an index and then fetching 80% of the table row by row is slower than reading the table in order, so the optimiser switches to a scan deliberately. Sargability gives the engine the **option** to seek; selectivity decides whether it takes it.

So the rule is to write sargable predicates by habit, because it costs nothing, and to reach for the query plan rather than assume when something is slow.

#### The escape hatch

When the function form is genuinely what you need, index the function instead of the column:

```sql
-- PostgreSQL: expression index
CREATE INDEX idx_users_lower_email ON Users (LOWER(email));
-- now WHERE LOWER(email) = 'a@b.com' can seek

-- MySQL 8: functional index
CREATE INDEX idx_orders_year ON Orders ((YEAR(created_at)));

-- SQL Server: persisted computed column, then index it
ALTER TABLE Users ADD email_lower AS LOWER(email) PERSISTED;
CREATE INDEX idx_users_email_lower ON Users (email_lower);
```

The predicate has to match the indexed expression closely for this to work, so it is a targeted fix for a known query rather than a general safety net.

---

### In code

How to confirm it rather than guess:

```sql
EXPLAIN SELECT * FROM Orders WHERE YEAR(created_at) = 2025;
-- MySQL: type: ALL, key: NULL, rows: ~ the whole table

EXPLAIN SELECT * FROM Orders WHERE created_at >= '2025-01-01' AND created_at < '2026-01-01';
-- MySQL: type: range, key: idx_created_at, rows: far fewer
```

The words to look for are `ALL` or `Seq Scan` against `range`, `ref` or `Index Scan`, and whether the `key` column names your index or is empty. In PostgreSQL use `EXPLAIN (ANALYZE, BUFFERS)` to get actual row counts beside the estimates; a large gap between estimated and actual rows usually means stale statistics rather than a sargability problem.

A worked rewrite:

```sql
-- Before: monthly report, 40 million rows, 12 seconds
SELECT DATE_FORMAT(created_at, '%Y-%m') AS month, COUNT(*)
FROM Orders
WHERE DATE_FORMAT(created_at, '%Y-%m') BETWEEN '2025-01' AND '2025-06'
GROUP BY 1;

-- After: same answer, index seek on the range
SELECT DATE_FORMAT(created_at, '%Y-%m') AS month, COUNT(*)
FROM Orders
WHERE created_at >= '2025-01-01'
  AND created_at <  '2025-07-01'
GROUP BY 1;
```

The function stays in `SELECT` and `GROUP BY`, where it costs nothing, because those run after the rows have been read. Only the `WHERE` clause needed changing. That split is the practical heart of the topic: **filter on raw columns, transform afterwards.**

---

### What they ask next

**"Does the optimiser not rewrite these itself?"**
Sometimes. Simple arithmetic on a constant side is often folded, and some engines recognise particular date patterns. But it cannot safely invert an arbitrary function, and anything involving collations, time zones or user-defined functions blocks it. Relying on it means your plan can change when the data or the version does.

**"Is `LIKE 'abc%'` sargable?"**
Yes. It is a prefix, which maps to a contiguous range in a sorted index, so it seeks. Only a leading wildcard breaks it.

**"How do I make a case-insensitive search sargable?"**
Three options: use a case-insensitive collation on the column, store a normalised lowercase copy and index that, or create an expression index on `LOWER(column)`. Which is best depends on the engine, and the collation route is usually cleanest when available.

**"Why would an index exist and still not be used?"**
Several reasons beyond sargability: the predicate matches too much of the table, statistics are stale so the planner mis-estimates, the leading column of a composite index is not in the predicate, or a type mismatch is converting the column. The plan tells you which.

**"Is `IS NULL` sargable?"**
In PostgreSQL and MySQL, yes, since NULLs are stored in the index. In Oracle, a B-tree index does not store entirely-NULL keys, so `IS NULL` on a single indexed column generally scans there.

**The common wrong answer** is "functions in WHERE are slow". They are not especially slow to compute; the cost is that the engine must compute one **per row** because it can no longer skip rows. Naming the mechanism, that the index's sort order no longer applies to what you asked, is what the question is actually testing.

---

### Say this in the interview

*"Sargable means a predicate the engine can use to seek an index, from Search ARGument ABLE. The test is whether the indexed column appears by itself on one side of the comparison. If it is wrapped in a function, involved in arithmetic, or implicitly converted to another type, the predicate is not sargable and the engine falls back to scanning.*

*The reason is that an index is a sorted structure. Its value is that knowing the value tells you where to look and what to skip. If I ask for YEAR of created_at equals 2025, the engine has an index sorted by created_at and a condition about the output of a function. It cannot invert an arbitrary function to turn that into a range of raw values, so the only correct plan is to read every row and compute the function. The data is available; the sort order simply does not apply to the question.*

*The usual offenders are a function on the column, arithmetic on the column, a LIKE with a leading wildcard, and implicit type conversion. The conversion one is the most dangerous because the query looks fine: if a VARCHAR column is compared to a number, MySQL converts the column rather than the literal, which silently turns it into a function on every row. The rewrite is always to get the column alone and express the condition as a range, so YEAR equals 2025 becomes greater than or equal to the first of January and less than the first of January next year. A leading wildcard needs a different structure entirely, a full text or trigram index, since no B-tree can help with suffixes.*

*Two caveats I would add. Sargability gives the optimiser the option to seek; selectivity decides whether it should. On a small table, or when the predicate matches most rows, a scan is genuinely cheaper and choosing it is correct. So I write sargable predicates by habit because they cost nothing, and I read the plan rather than assume when something is slow, looking for a sequential scan where I expected a range scan and checking whether the key column names the index.*

*And when the function form is what I actually need, I index the expression rather than the column: an expression index in PostgreSQL, a functional index in MySQL 8, or a persisted computed column in SQL Server. The predicate has to match the indexed expression, so it is a targeted fix for a known query.*

*The practical summary is: filter on raw columns, transform afterwards. Functions in SELECT and GROUP BY are free, because those run after the rows are read. It is only the WHERE clause where it costs you the index."*
