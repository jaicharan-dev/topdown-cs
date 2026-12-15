---
id: 1-null-and-three-valued-logic
title: "NULL and Three-Valued Logic"
description: "NULL is not a value and not a blank, it is the absence of information, and every strange result in SQL follows from that one fact"

sidebar_position: 1
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">SQL Essentials</span>

> **Interview Question:** "What is NULL in SQL? Why does `= NULL` never match anything, why can `NOT IN` return no rows at all when the subquery contains a NULL, and how do aggregates, `COUNT`, `GROUP BY` and `UNIQUE` each treat NULL?"

---

### Picture it

A paper form with a box marked **date of birth**.

Three people hand the form back. The first wrote 14 March 1996. The second wrote nothing, because they would rather not say. The third wrote nothing, because the pen ran out.

Now someone asks you: **were these two people born on the same day?**

For two filled-in forms you answer yes or no. For the two blank ones you cannot answer yes, and here is the part people get wrong, you cannot answer **no** either. You have no idea. They might share a birthday. They might not. The honest answer is a third one: **I do not know.**

That third answer is NULL's entire personality. NULL does not mean zero and it does not mean the empty string. Zero is a number you know. An empty string is a piece of text you know, and it happens to be empty. NULL means **the information is not here**, and you cannot compare two things you do not have.

Everything that follows, every surprising result, every query that mysteriously returns nothing, comes from SQL being rigorously honest about not knowing.

---

### The proper terms

#### NULL is a marker, not a value

A column holding NULL does not contain anything. NULL is a flag on the slot saying "nothing recorded here". This is why it has no data type of its own, why two NULLs are not equal, and why it cannot be compared with `=` at all.

The practical consequence is that **NULL is never equal to anything, including itself**:

```sql
SELECT NULL = NULL;    -- not true, and not false either
SELECT NULL <> NULL;   -- also neither
SELECT NULL = 5;       -- neither
```

#### Three-valued logic

Most languages have two truth values. SQL has three: `TRUE`, `FALSE` and `UNKNOWN`. Any comparison involving NULL produces `UNKNOWN`.

`UNKNOWN` then spreads through `AND`, `OR` and `NOT` by its own rules:

| expression | result |
|---|---|
| `TRUE AND UNKNOWN` | UNKNOWN |
| `FALSE AND UNKNOWN` | **FALSE** |
| `TRUE OR UNKNOWN` | **TRUE** |
| `FALSE OR UNKNOWN` | UNKNOWN |
| `NOT UNKNOWN` | UNKNOWN |

Two of those are worth reading twice. `FALSE AND UNKNOWN` is `FALSE`, because whatever the unknown turns out to be, one false side already settles it. `TRUE OR UNKNOWN` is `TRUE` for the mirror reason. SQL resolves what it can and gives up only when the unknown genuinely matters.

Note `NOT UNKNOWN` is still `UNKNOWN`. You cannot flip your way out of not knowing.

#### WHERE keeps only TRUE

This is the rule that makes three-valued logic visible. `WHERE` does not keep rows that are "not false". It keeps rows that are **true**, and discards both `FALSE` and `UNKNOWN`.

So given a `salary` column where some rows are NULL:

```sql
SELECT * FROM Employee WHERE salary > 100;    -- NULL salaries dropped
SELECT * FROM Employee WHERE salary <= 100;   -- NULL salaries dropped again
```

Those two queries do **not** add up to the whole table. The NULL rows fall out of both, which is the single most common way a NULL quietly eats rows. The same applies to `CHECK` constraints in reverse: a `CHECK` passes unless it is actually `FALSE`, so `UNKNOWN` is accepted.

To find the missing ones you need the dedicated operator:

```sql
SELECT * FROM Employee WHERE salary IS NULL;
```

`IS NULL` and `IS NOT NULL` are not comparisons. They are tests of the marker itself, and they always return `TRUE` or `FALSE`, never `UNKNOWN`.

#### NOT IN, the trap that returns nothing

This is the one that costs people interviews, and it is pure three-valued logic.

```sql
SELECT name FROM Employee
WHERE id NOT IN (SELECT manager_id FROM Employee);
```

Looks like "everyone who is not a manager". If a single row has a NULL `manager_id`, this query returns **zero rows**, always, no matter how big the table is.

Here is why. `NOT IN (1, 2, NULL)` expands to:

```text
id <> 1  AND  id <> 2  AND  id <> NULL
```

That last comparison is `UNKNOWN` for every row. And `TRUE AND UNKNOWN` is `UNKNOWN`, which `WHERE` discards. Even for a row where `id` is 7 and clearly not in the list, SQL reasons: 7 is not 1, 7 is not 2, and 7 might be whatever that NULL is hiding. So it cannot say the row qualifies, and out it goes.

`IN` does not have this problem in the same way. `id IN (1, 2, NULL)` is `TRUE` for id 1, and `UNKNOWN` rather than `FALSE` for id 7, so you lose non-matches but matches still come through.

The fixes, best first:

```sql
-- NOT EXISTS uses a correlated test and is immune
SELECT name FROM Employee e
WHERE NOT EXISTS (
  SELECT 1 FROM Employee m WHERE m.manager_id = e.id
);

-- or exclude the NULLs from the list
WHERE id NOT IN (SELECT manager_id FROM Employee WHERE manager_id IS NOT NULL);
```

`NOT EXISTS` is the habit worth forming. It behaves the same whether or not NULLs are present, and on most engines it plans as an anti join, which is the operation you actually wanted.

#### Aggregates skip NULL, and that is usually what you want

Every aggregate except `COUNT(*)` ignores NULL inputs:

```sql
AVG(salary)   -- sum of non-NULL salaries / count of non-NULL salaries
SUM(salary)   -- NULL rows contribute nothing
MAX(salary)   -- NULLs are not candidates
```

So `AVG` is not the same as `SUM(salary) / COUNT(*)`. It is `SUM(salary) / COUNT(salary)`. If half your rows are NULL, those two differ by a factor of two, and only one of them is the average salary of the people whose salary you know.

One more edge: an aggregate over **zero** rows returns NULL, not zero. `SUM` of nothing is NULL. `COUNT` of nothing is 0, because counting is the exception.

#### COUNT(\*) against COUNT(column)

```sql
COUNT(*)          -- rows, full stop, NULLs included
COUNT(salary)     -- rows where salary IS NOT NULL
COUNT(DISTINCT salary)  -- distinct non-NULL values
```

`COUNT(*)` is not "count the star column". It is a special form meaning count the rows. When the two disagree, the gap is exactly the number of NULLs, which makes `COUNT(*) - COUNT(col)` a tidy way to measure them.

#### Where NULLs are treated as equal after all

SQL is inconsistent here, and the inconsistency is examinable. For **comparison**, two NULLs are not equal. For **grouping and duplicate removal**, they are treated as the same thing:

- `GROUP BY` collects all NULLs into **one** group.
- `DISTINCT` keeps **one** NULL.
- `UNION` removes duplicate NULLs.
- `ORDER BY` puts NULLs all together at one end.

The reasoning is that grouping asks "is this the same slot value?" rather than "do these represent the same fact?". It is a pragmatic choice, not a logical one.

Where NULLs sort is engine-dependent. PostgreSQL and Oracle put them **last** ascending; MySQL and SQL Server put them **first**. PostgreSQL and Oracle let you say `ORDER BY salary NULLS LAST` explicitly; in MySQL you sort by `salary IS NULL` first to force it.

#### UNIQUE lets NULLs through

A `UNIQUE` constraint permits multiple NULLs in most engines, because two NULLs are not equal so they do not violate uniqueness. SQL Server is the exception and allows only one. A `PRIMARY KEY` forbids NULL entirely, which is one of the two things that separates it from a unique index.

---

### In code

The functions that convert NULL into something usable:

```sql
-- COALESCE: first non-NULL argument, any number of them, standard SQL
SELECT COALESCE(nickname, first_name, 'Anonymous') FROM Users;

-- NULLIF: NULL when the two are equal, otherwise the first.
-- Classic use is guarding a division
SELECT total / NULLIF(count_of_items, 0) FROM Orders;   -- NULL, not an error

-- IFNULL (MySQL) / ISNULL (SQL Server): two-argument COALESCE, not portable
```

`NULLIF` guarding a divide is worth remembering. Division by zero raises an error and kills the whole query; division by NULL quietly yields NULL, which a report can display as a blank.

Concatenation is a portability trap. In Oracle and MySQL's `CONCAT`, a NULL argument is often treated as empty text. In PostgreSQL and SQL Server, `'a' || NULL` is NULL, so one missing middle name blanks the entire full name:

```sql
-- safe in PostgreSQL
SELECT first_name || ' ' || COALESCE(middle_name || ' ', '') || last_name FROM Users;

-- or use CONCAT_WS, which skips NULLs and inserts the separator for you
SELECT CONCAT_WS(' ', first_name, middle_name, last_name) FROM Users;
```

And in joins, a NULL on either side simply never matches, which is how an inner join silently drops rows and why a `LEFT JOIN` manufactures NULLs for the rows that found no partner:

```sql
SELECT e.name, d.name
FROM Employee e
LEFT JOIN Department d ON e.dept_id = d.id;
-- d.name is NULL both when dept_id was NULL and when the department is missing.
-- Those are different facts and the result cannot tell them apart.
```

---

### What they ask next

**"Is NULL the same as an empty string or zero?"**
No. Zero and `''` are values you know. NULL is the absence of a value. In Oracle this is muddier, because Oracle historically stores an empty string as NULL, which is a well-known deviation from the standard and a portability hazard.

**"Why does `COUNT(*)` not skip NULLs when every other aggregate does?"**
Because `COUNT(*)` counts rows rather than values, so there is no value to be missing. `COUNT(column)` does skip them, and that is the form consistent with the rest.

**"How do I sort with NULLs last in MySQL?"**
`ORDER BY col IS NULL, col`. The boolean sorts 0 before 1, so the known values come first. PostgreSQL and Oracle have `NULLS FIRST` and `NULLS LAST` directly.

**"Does an index store NULLs?"**
In PostgreSQL and MySQL, yes, so `IS NULL` can use an index. Oracle B-tree indexes do not store entirely-NULL keys, which is why `IS NULL` on a single indexed column often forces a full scan there. This surprises people moving between engines.

**"What is the difference between `NOT IN`, `NOT EXISTS` and a LEFT JOIN with IS NULL?"**
All three express an anti join. `NOT EXISTS` and the `LEFT JOIN ... IS NULL` pattern handle NULLs correctly; `NOT IN` does not. Modern planners usually produce the same plan for the first two, so prefer `NOT EXISTS` for clarity and safety.

**"Should columns be NOT NULL by default?"**
Generally yes. Every nullable column is a question the reader of your schema has to answer about what the absence means, and every query against it has to handle three outcomes instead of two. Make a column nullable when "not known yet" is a genuine state worth recording, not as a default.

**The common wrong answer** is "NULL means empty". That gets simple cases right and then fails on `NOT IN`, on `AVG`, and on the two queries with opposite `WHERE` clauses that together miss rows. The accurate sentence is that NULL means **unknown**, and SQL would rather return `UNKNOWN` than guess.

---

### Say this in the interview

*"NULL is not a value, it is a marker meaning the information is absent. Because there is no value there, NULL is not equal to anything, including another NULL, and any comparison involving it produces a third truth value, UNKNOWN. That is three-valued logic: TRUE, FALSE and UNKNOWN. UNKNOWN propagates through AND and OR, although not blindly, since FALSE AND UNKNOWN is FALSE and TRUE OR UNKNOWN is TRUE, because in those cases the known side already decides the outcome.*

*The rule that makes this visible is that WHERE keeps only rows evaluating to TRUE. It discards FALSE and UNKNOWN alike, so `WHERE salary > 100` and `WHERE salary <= 100` do not between them cover the table. Rows with a NULL salary fall out of both. To find those you need IS NULL, which tests the marker rather than comparing a value, so it always returns TRUE or FALSE.*

*The classic trap is NOT IN against a subquery that yields a NULL. `x NOT IN (1, 2, NULL)` expands to x is not 1 AND x is not 2 AND x is not NULL, and that final term is UNKNOWN for every row. TRUE AND UNKNOWN is UNKNOWN, WHERE drops it, and the query returns zero rows regardless of the data. NOT EXISTS is immune because it asks whether a matching row was found rather than comparing against a list, and it usually plans as an anti join, so I reach for NOT EXISTS by default.*

*For aggregates, everything except COUNT star ignores NULL inputs. So AVG is SUM over COUNT of the non-NULL values, not over the row count, and an aggregate across zero rows returns NULL rather than zero, except COUNT which returns zero. COUNT star counts rows, COUNT of a column counts non-NULL values, and the difference between them is the number of NULLs.*

*SQL is deliberately inconsistent in one place worth flagging. For comparison two NULLs are unequal, but for GROUP BY, DISTINCT and UNION they are folded together, so grouping yields a single NULL group. Sort position is engine-specific: PostgreSQL and Oracle sort NULLs last ascending, MySQL and SQL Server first. And UNIQUE permits multiple NULLs in most engines because they do not compare equal, while a PRIMARY KEY forbids NULL outright.*

*In practice I handle them with COALESCE for a fallback and NULLIF to guard a division, since dividing by NULL yields NULL instead of raising an error. And I prefer NOT NULL on columns unless absence is genuinely a state I need to record, because every nullable column turns a two-outcome query into a three-outcome one."*
