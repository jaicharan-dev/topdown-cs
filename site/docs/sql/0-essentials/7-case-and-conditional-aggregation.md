---
id: 7-case-and-conditional-aggregation
title: "CASE and Conditional Aggregation"
description: "CASE turns a condition into a value, and putting one inside SUM or COUNT is how you count several different things in a single pass over the table"

sidebar_position: 7
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">SQL Essentials</span>

> **Interview Question:** "What is the difference between simple and searched `CASE`? What is conditional aggregation and why is it better than running several queries? Why does `COUNT(CASE WHEN ...)` need an `ELSE NULL` but `SUM(CASE WHEN ...)` needs an `ELSE 0`?"

---

### Picture it

A pile of a thousand order forms, and a manager who wants three numbers: how many were delivered, how many cancelled, how many are still open.

**The obvious way.** Go through the pile counting delivered. Go through it again counting cancelled. Go through it a third time counting open. Three passes, three thousand forms handled, and the three numbers arrive on three separate pieces of paper that someone then has to staple together.

**The better way.** Go through the pile **once**, with three tally marks on one sheet. Pick up a form, look at it, and add a mark to whichever column it belongs in. One pass, one sheet, three numbers side by side.

That second method is conditional aggregation. `CASE` is the act of looking at the form and deciding which column it belongs in. Wrapping it in `SUM` or `COUNT` is the tally.

The reason it matters is not elegance. It is that the table is read once instead of three times, and the answer arrives as one row with three columns rather than three results you have to join back together.

---

### The proper terms

#### CASE is an expression, not a statement

`CASE` produces a **value**. That means it can go anywhere a value can go: in `SELECT`, inside an aggregate, in `WHERE`, in `GROUP BY`, in `ORDER BY`, even in `UPDATE ... SET`.

It is not a control-flow statement like an `if` in a programming language. Nothing branches; an expression is evaluated and a value comes out.

**Searched CASE**, the general form. Each `WHEN` holds a full condition, and the first one that is true wins:

```sql
CASE
  WHEN salary > 100000 THEN 'High'
  WHEN salary >  50000 THEN 'Medium'
  ELSE 'Low'
END
```

**Simple CASE**, shorthand when every test compares the same expression against a constant:

```sql
CASE department
  WHEN 'Sales'       THEN 'Revenue'
  WHEN 'Engineering' THEN 'Product'
  ELSE 'Other'
END
```

Simple `CASE` compares with `=`, which means **it cannot match NULL**. `CASE col WHEN NULL THEN ...` never fires, because `col = NULL` is UNKNOWN rather than true. To handle a NULL you need the searched form with `WHEN col IS NULL`.

#### Order matters, and ELSE defaults to NULL

The `WHEN` branches are tested top to bottom and the **first** match wins, so overlapping conditions are resolved by position. Writing the broad case first silently hides the narrow one:

```sql
-- wrong: everything over 50000 is caught by the first branch
CASE
  WHEN salary > 50000  THEN 'Medium'
  WHEN salary > 100000 THEN 'High'      -- unreachable
END
```

Omitting `ELSE` means an unmatched row gets **NULL**, not an error and not zero. That is the single most useful fact on this page, and the next section is built on it.

#### Conditional aggregation

Aggregates ignore NULL. `CASE` without a matching branch produces NULL. Put those two together and you get a filter that lives inside the aggregate:

```sql
SELECT
  COUNT(*)                                            AS total,
  COUNT(CASE WHEN status = 'delivered' THEN 1 END)    AS delivered,
  COUNT(CASE WHEN status = 'cancelled' THEN 1 END)    AS cancelled,
  SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END)    AS open
FROM Orders;
```

One pass. Four numbers. No joins, no repeated scans.

#### Why COUNT wants no ELSE and SUM wants ELSE 0

This is the detail they are testing, and it follows directly from how each aggregate treats NULL.

**`COUNT(expression)` counts non-NULL values.** So a row that fails the condition must produce NULL to be skipped. Leaving `ELSE` off does exactly that. Adding `ELSE 0` would be a **bug**, because 0 is not NULL, so every row would be counted and you would get the table's row count every time.

```sql
COUNT(CASE WHEN status = 'delivered' THEN 1 END)          -- correct
COUNT(CASE WHEN status = 'delivered' THEN 1 ELSE 0 END)   -- always equals COUNT(*)
```

**`SUM(expression)` adds the values.** A row that fails should contribute nothing, and both NULL and 0 do that, since SUM ignores NULL. So `ELSE 0` is harmless here and many people write it for readability.

There is one difference. Over **zero** matching rows, `SUM` of all-NULL returns NULL while `SUM` with `ELSE 0` returns 0. If the result feeds a calculation or a report, that distinction matters, and `COALESCE(SUM(...), 0)` makes it explicit either way.

The short rule: **`COUNT` must see NULL, so leave `ELSE` off. `SUM` must see a number, so `ELSE 0`.**

#### Percentages and averages

An average of a 1-or-0 flag is a proportion, which saves a division:

```sql
-- what fraction of orders were delivered
SELECT AVG(CASE WHEN status = 'delivered' THEN 1.0 ELSE 0 END) AS delivered_rate
FROM Orders;
```

Note `1.0` rather than `1`. With integers, many engines perform integer division and give you 0. Make one side a decimal, or multiply by `100.0`.

And the general percentage shape, which appears constantly:

```sql
SELECT
  ROUND(100.0 * SUM(CASE WHEN status = 'delivered' THEN 1 ELSE 0 END) / COUNT(*), 2)
    AS pct_delivered
FROM Orders;
```

#### FILTER, the cleaner form

Standard SQL has a dedicated syntax for exactly this, supported by PostgreSQL and SQLite:

```sql
SELECT
  COUNT(*) FILTER (WHERE status = 'delivered') AS delivered,
  SUM(amount) FILTER (WHERE status = 'open')   AS open_value
FROM Orders;
```

It says what it means and avoids the `ELSE` question entirely. MySQL and SQL Server do not have it, so `CASE` remains the portable answer.

#### Pivoting

Conditional aggregation with a `GROUP BY` is how you turn rows into columns without a dedicated `PIVOT` keyword:

```sql
SELECT
  region,
  SUM(CASE WHEN quarter = 'Q1' THEN revenue ELSE 0 END) AS q1,
  SUM(CASE WHEN quarter = 'Q2' THEN revenue ELSE 0 END) AS q2,
  SUM(CASE WHEN quarter = 'Q3' THEN revenue ELSE 0 END) AS q3,
  SUM(CASE WHEN quarter = 'Q4' THEN revenue ELSE 0 END) AS q4
FROM Sales
GROUP BY region;
```

The columns have to be written out, because SQL needs to know the shape of its result before it runs. Pivoting over an unknown set of values needs dynamic SQL or the work moved to the application.

---

### In code

**Custom sort order.** `CASE` in `ORDER BY` lets you sort by something other than the stored value:

```sql
SELECT * FROM Tasks
ORDER BY CASE priority
           WHEN 'critical' THEN 1
           WHEN 'high'     THEN 2
           WHEN 'normal'   THEN 3
           ELSE 4
         END,
         created_at;
```

Alphabetically, "critical" sorts after "high", which is not the order anybody wants. Note this is not sargable, so on a large table a stored sort key column beats it.

**Guarding a division**, where `NULLIF` is the shorter form of the same idea:

```sql
SELECT CASE WHEN total = 0 THEN NULL ELSE revenue / total END FROM Reports;
SELECT revenue / NULLIF(total, 0) FROM Reports;    -- same thing
```

**Updating several rows differently in one statement:**

```sql
UPDATE Employee
SET salary = CASE
               WHEN rating = 'A' THEN salary * 1.15
               WHEN rating = 'B' THEN salary * 1.08
               ELSE salary
             END
WHERE department = 'Sales';
```

The `ELSE salary` matters. Without it, everyone who is not an A or B has their salary set to NULL, because an unmatched `CASE` returns NULL and the `UPDATE` happily writes it. This is a genuinely dangerous omission and worth saying out loud in an interview.

**Counting two things about different columns in one pass:**

```sql
-- how many users have confirmed, and how many of those also paid
SELECT
  COUNT(CASE WHEN confirmed_at IS NOT NULL THEN 1 END) AS confirmed,
  COUNT(CASE WHEN confirmed_at IS NOT NULL
              AND paid_at      IS NOT NULL THEN 1 END) AS confirmed_and_paid
FROM Users;
```

---

### What they ask next

**"Is CASE evaluated in order, and does it short-circuit?"**
Logically yes, first match wins. Whether the engine physically evaluates later branches is not guaranteed, so do not rely on `CASE` to protect against an error such as a divide by zero in a later branch. Use `NULLIF` for that.

**"Can all branches return different types?"**
No. `CASE` has a single result type, worked out from the branches, so mixing a number and a string is either an error or an implicit conversion depending on the engine. Keep the branches the same type.

**"Why is my COUNT with CASE returning the total row count?"**
Almost certainly an `ELSE 0`. `COUNT` counts non-NULL values and 0 is not NULL. Remove the `ELSE`.

**"Can I use a column alias defined by a CASE in the WHERE clause?"**
No. `SELECT` is evaluated after `WHERE`, so the alias does not exist yet. Repeat the expression, or wrap the query in a subquery or CTE.

**"Is conditional aggregation faster than several queries?"**
Usually much faster, because the table is scanned once rather than once per condition. The alternative, a `UNION` of several counts, also reads the table repeatedly. The exception is when each condition is highly selective and separately indexed, where several small index seeks can beat one full scan.

**"When would you use GROUP BY over a CASE instead?"**
When you want one row per category rather than one column per category. The difference is the shape of the answer. Grouping by a `CASE` also silently omits categories with no rows, which conditional aggregation does not, since every branch produces a column whether or not anything matched.

**The common wrong answer** is describing `CASE` as "SQL's if statement". That gets simple uses right and misses what the question is about: it is an **expression that produces a value**, which is why it can sit inside an aggregate, and that is what makes conditional aggregation possible.

---

### Say this in the interview

*"CASE is an expression rather than a statement, so it evaluates to a value and can appear anywhere a value can: in SELECT, inside an aggregate, in ORDER BY, in GROUP BY, in an UPDATE SET. There are two forms. Searched CASE has a full condition in every WHEN. Simple CASE compares one expression against constants, which is shorter but cannot match NULL, since it compares with equals and equals NULL is UNKNOWN. Branches are tested in order, first match wins, so a broad condition written first hides a narrower one after it. And with no ELSE, an unmatched row yields NULL.*

*That last point is what makes conditional aggregation work. Aggregates ignore NULL, so a CASE that returns NULL for rows I do not want is a filter inside the aggregate. I can count delivered, cancelled and open orders as three columns of one row, with a single pass over the table, instead of three separate queries each scanning it again.*

*The detail worth getting right is ELSE. COUNT counts non-NULL values, so the failing rows must produce NULL, which means leaving ELSE off. Adding ELSE 0 there is a bug, because zero is not null and the count becomes the row count. SUM adds values, so failing rows must contribute nothing, and both NULL and zero do that, so ELSE 0 is fine and reads better. The one difference is that over zero matching rows SUM returns NULL without ELSE and zero with it, so I wrap it in COALESCE when the result feeds a calculation.*

*PostgreSQL and SQLite have a FILTER clause that says this directly, COUNT star FILTER WHERE status equals delivered, which avoids the ELSE question entirely. MySQL and SQL Server do not have it, so CASE is the portable form.*

*Beyond counting, the same pattern pivots rows into columns, one SUM with a CASE per output column, which is how you pivot without a PIVOT keyword. The columns have to be listed, because the result shape has to be known before the query runs.*

*One practical warning. In an UPDATE, a CASE with no ELSE sets the unmatched rows to NULL rather than leaving them alone, because the UPDATE writes whatever the expression returns. So an UPDATE driven by CASE needs an explicit ELSE naming the existing column."*
