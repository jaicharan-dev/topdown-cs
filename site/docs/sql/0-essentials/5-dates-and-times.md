---
id: 5-dates-and-times
title: "Dates and Times in SQL"
description: "Half-open ranges, why a function around a date column costs you the index, and the time zone decision that has to be made once rather than per query"

sidebar_position: 5
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">SQL Essentials</span>

> **Interview Question:** "How do you filter rows for a given month correctly? Why is `WHERE YEAR(created_at) = 2025` a problem? What is the difference between `DATETIME` and `TIMESTAMP`, and how should time zones be handled?"

---

### Picture it

Two different things get called "a date".

**A label on a calendar.** Someone's birthday is 14 March. It is 14 March in Delhi and 14 March in Toronto. It does not refer to an instant; it refers to a square on a grid everyone agrees about.

**A moment in time.** An order was placed at a particular instant. That instant is one thing, but it has a different name depending on where you are standing: 9pm Monday in London is 2:30am Tuesday in Delhi. Same moment, two labels, and if you store the label instead of the moment you cannot tell which one you meant later.

Most date bugs come from confusing these two. A birthday is a label and should never be converted between time zones. An order timestamp is a moment and must be anchored to one, usually UTC, with the conversion to a local label done only at the edge where it is displayed.

The second recurring theme is subtler: a day is **not** a point, it is an interval. "The orders on 31 January" means everything from midnight on the 31st up to, but not including, midnight on the 1st. Ranges that forget this lose a day's worth of data in the last few hours.

---

### The proper terms

#### The types, and which one stores a time zone

| type | holds | time zone |
|---|---|---|
| `DATE` | calendar day | none, and correctly so |
| `TIME` | clock time | usually none |
| `DATETIME` (MySQL, SQL Server) | date and time | **none**, stored and returned literally |
| `TIMESTAMP` (MySQL) | date and time | converted to UTC on write, back to the session zone on read |
| `TIMESTAMP` (PostgreSQL) | date and time | none, despite the name |
| `TIMESTAMPTZ` (PostgreSQL) | an instant | stored as UTC, rendered in the session zone |

The naming is genuinely confusing across engines. PostgreSQL's plain `TIMESTAMP` carries no zone, which is the opposite of what MySQL's `TIMESTAMP` does. If you remember one thing: **PostgreSQL's `TIMESTAMPTZ` and MySQL's `TIMESTAMP` store instants; `DATETIME` and PostgreSQL's `TIMESTAMP` store labels.**

MySQL's `TIMESTAMP` also has a range limit, ending in 2038, which `DATETIME` does not.

#### The time zone rule

Store instants in UTC. Convert at the edges, when displaying to a user or accepting input from one. Keep the user's zone as a separate column if you need to render their local time later, because an offset is not a zone: `+05:30` does not tell you whether daylight saving applies next month, and `Asia/Kolkata` does.

The reason to decide this once at the schema level rather than per query is that mixed storage cannot be fixed by a query. If half the rows are local and half are UTC, no `CONVERT_TZ` will sort them out, because the information about which is which was never recorded.

#### Half-open ranges

This is the single most common date bug.

```sql
-- WRONG when created_at has a time component
WHERE created_at BETWEEN '2025-01-01' AND '2025-01-31'
```

`BETWEEN` is inclusive on both ends, and `'2025-01-31'` as a timestamp means `2025-01-31 00:00:00`. So this captures the first instant of the 31st and silently discards the other 23 hours and 59 minutes of it.

The fix is a **half-open** interval: inclusive at the start, exclusive at the end.

```sql
-- RIGHT, and it stays right for DATE, DATETIME or TIMESTAMP
WHERE created_at >= '2025-01-01'
  AND created_at <  '2025-02-01'
```

This form has three virtues. It cannot lose the tail of the last day whatever the precision of the column, including fractional seconds. Consecutive periods tile exactly with no gap and no overlap. And both comparisons are against a bare column, so an index on `created_at` can be used.

Make it the habit for every range, dates included. `BETWEEN` is fine for `DATE` columns with no time part, and the moment someone widens that column to `DATETIME` the query starts quietly under-reporting.

#### Keep functions off the column

```sql
-- non-sargable: the index on created_at cannot be used
WHERE YEAR(created_at) = 2025
WHERE DATE(created_at) = '2025-06-01'
WHERE DATE_FORMAT(created_at, '%Y-%m') = '2025-06'
```

Wrapping the column in a function hides it from the index. The engine cannot look up a range of `created_at` values, because what it has been given is a condition on the *output* of a function, so it must compute that function for every row. A full scan on a large table.

Every one of those rewrites to a range:

```sql
WHERE created_at >= '2025-01-01' AND created_at < '2026-01-01'
WHERE created_at >= '2025-06-01' AND created_at < '2025-06-02'
WHERE created_at >= '2025-06-01' AND created_at < '2025-07-01'
```

Same rows, index usable. If you genuinely need the function form, some engines let you index the expression itself: PostgreSQL has expression indexes, MySQL 8 has functional indexes, SQL Server has computed columns you can index.

#### Truncating to a period

Grouping by month is where portability falls apart.

```sql
-- PostgreSQL
SELECT DATE_TRUNC('month', created_at) AS month, COUNT(*) FROM Orders GROUP BY 1;

-- MySQL
SELECT DATE_FORMAT(created_at, '%Y-%m-01') AS month, COUNT(*) FROM Orders GROUP BY 1;

-- SQL Server
SELECT DATEFROMPARTS(YEAR(created_at), MONTH(created_at), 1) AS month, COUNT(*) FROM Orders GROUP BY ...;
```

Note this is a `GROUP BY`, not a `WHERE`. Calling a function in `GROUP BY` or `SELECT` is fine, because those run after the rows have been read; the sargability problem is specific to filtering. So the usual shape is a half-open range in `WHERE` to pick the rows and a truncation in `GROUP BY` to bucket them.

Prefer truncating to a real date over formatting to a string. `'2025-06-01'` as a date sorts and compares correctly; `'June 2025'` as text sorts alphabetically, which puts April before January.

#### Differences, and an argument order trap

```sql
-- MySQL: end first, returns days
DATEDIFF('2025-03-10', '2025-03-01')             -- 9

-- SQL Server: unit first, then start, then end
DATEDIFF(day, '2025-03-01', '2025-03-10')        -- 9

-- PostgreSQL: plain subtraction gives an interval
SELECT '2025-03-10'::date - '2025-03-01'::date;  -- 9
SELECT AGE('2025-03-10', '2025-03-01');          -- interval, for years and months
```

MySQL and SQL Server take their arguments in opposite orders, and both return a number with no unit attached, so a sign error is easy and silent. SQL Server's `DATEDIFF` also counts **boundary crossings**, not elapsed time: `DATEDIFF(year, '2024-12-31', '2025-01-01')` is 1, despite one day passing.

Adding intervals:

```sql
created_at + INTERVAL 1 DAY                      -- MySQL
created_at + INTERVAL '1 day'                    -- PostgreSQL
DATEADD(day, 1, created_at)                      -- SQL Server
```

---

### In code

The shapes worth having ready.

```sql
-- Last 30 days, not counting today, half-open
WHERE activity_date >= CURRENT_DATE - INTERVAL 30 DAY
  AND activity_date <  CURRENT_DATE

-- Monthly totals for one year: range filter, truncated grouping
SELECT DATE_TRUNC('month', created_at) AS month,
       COUNT(*) AS orders,
       SUM(amount) AS revenue
FROM Orders
WHERE created_at >= '2025-01-01'
  AND created_at <  '2026-01-01'
GROUP BY 1
ORDER BY 1;

-- Rows per day with no gaps, using a generated calendar.
-- Without this, days with zero rows simply do not appear.
WITH days AS (
  SELECT generate_series('2025-01-01'::date, '2025-01-31'::date, '1 day')::date AS d
)
SELECT days.d, COUNT(o.id) AS orders
FROM days
LEFT JOIN Orders o ON o.created_at >= days.d AND o.created_at < days.d + 1
GROUP BY days.d
ORDER BY days.d;
```

That last pattern solves a reporting bug people hit constantly: grouping by day only produces days that **have** rows, so a chart built from it draws a line straight through the quiet days instead of showing a zero. The calendar table, left joined, forces every day to appear. PostgreSQL has `generate_series`; MySQL 8 can do it with a recursive CTE; most warehouses keep a permanent date dimension table for exactly this.

An age calculation that is actually correct, which plain subtraction is not:

```sql
-- born 2000-03-10, today 2025-03-09: this gives 24, not 25
SELECT YEAR(CURRENT_DATE) - YEAR(dob)
     - (CASE WHEN (MONTH(CURRENT_DATE), DAY(CURRENT_DATE)) < (MONTH(dob), DAY(dob))
             THEN 1 ELSE 0 END) AS age
FROM Users;
```

---

### What they ask next

**"Why not just use BETWEEN for dates?"**
It is safe only when the column has no time component and you are certain it never will. For anything with a time, `BETWEEN` loses almost all of the final day. The half-open form is correct in both cases, so there is little reason to keep two habits.

**"Is `WHERE DATE(created_at) = CURRENT_DATE` wrong?"**
It returns the right rows and it cannot use an index on `created_at`. On a small table nobody notices; on a large one it is a full scan. Rewrite as a half-open range on the bare column.

**"Should I store a time zone offset or a zone name?"**
A zone name such as `Asia/Kolkata`. An offset is only correct for one instant, because daylight saving changes it, so an offset stored today may be wrong for a date six months from now.

**"How do I store a recurring local event, like a 9am daily standup?"**
As a local time plus a zone name, not as a UTC instant. The point of the event is that it is 9am where the people are, so it must survive a daylight saving change. Resolve it to an instant only when scheduling each occurrence.

**"What is the difference between CURRENT_DATE, NOW() and CURRENT_TIMESTAMP?"**
`CURRENT_DATE` drops the time. `NOW()` and `CURRENT_TIMESTAMP` give date and time, and in most engines they are fixed for the duration of the statement or transaction rather than ticking during it, which is what makes a query's results internally consistent.

**The common wrong answer** is treating dates as strings that happen to sort well. It works until a format changes, a time component appears, or a time zone gets involved, and then it fails quietly rather than loudly. Use the date types, filter with half-open ranges, and keep functions out of the `WHERE` clause.

---

### Say this in the interview

*"The first distinction I would draw is between a calendar label and an instant. A birthday is a label; it is the same date everywhere and should never be time zone converted. An order time is an instant, and it needs a zone to be meaningful. Mixing those up is where most date bugs start.*

*For types: DATE holds a calendar day with no zone, which is correct. The confusing part is TIMESTAMP, because it means different things per engine. MySQL's TIMESTAMP converts to UTC on write and back to the session zone on read, while its DATETIME stores the literal value with no zone. PostgreSQL is the reverse of what the name suggests: plain TIMESTAMP has no zone and TIMESTAMPTZ is the one that stores an instant. My rule is to store instants in UTC, keep the user's zone as a separate column using a zone name rather than an offset since daylight saving makes an offset wrong half the year, and convert only at the edges.*

*For filtering, I always use a half-open range: greater than or equal to the start, strictly less than the start of the next period. BETWEEN is inclusive at both ends, so BETWEEN the first and the thirty-first of January captures only the first instant of the thirty-first and discards the rest of that day. The half-open form is correct whatever the column's precision, consecutive periods tile without gaps or overlaps, and both comparisons are against the bare column so the index is usable.*

*That last point is the other half of the answer. Wrapping the column in a function, like YEAR of created_at equals 2025, makes the predicate non-sargable: the engine has a condition on the function's output rather than on the column, so it cannot seek the index and falls back to a scan. The rewrite is always a range on the bare column. Functions in GROUP BY or SELECT are fine, because those run after the rows are read, so the normal shape is a range filter in WHERE and a DATE_TRUNC in GROUP BY.*

*Two portability traps I would flag. MySQL's DATEDIFF takes end then start, SQL Server's takes a unit then start then end, so the sign is easy to get backwards. And SQL Server's DATEDIFF counts boundary crossings rather than elapsed time, so New Year's Eve to New Year's Day is one year.*

*Finally, for reporting: grouping by day only returns days that have rows, so a quiet day vanishes rather than showing zero. If the output feeds a chart I join against a generated calendar or a date dimension table so every period appears."*
