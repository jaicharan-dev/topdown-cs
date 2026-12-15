---
id: 8-distinct-and-duplicates
title: "DISTINCT and Duplicates"
description: "DISTINCT is a sort you are paying for, it applies to the whole row rather than one column, and most of the time it is hiding a join that multiplied your rows"

sidebar_position: 8
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">SQL Essentials</span>

> **Interview Question:** "What does `DISTINCT` apply to, the column after it or the whole select list? Why is it expensive? What is the difference between `DISTINCT` and `GROUP BY`? And why is a `DISTINCT` on a joined query usually a warning sign?"

---

### Picture it

A box of ten thousand business cards, and someone asks for the list of companies represented.

To answer you have to know whether you have already seen a company, and the only way to know that is to compare each card against everything seen so far. Done naively that is ten thousand comparisons per card. Done sensibly you **sort** the box first, and then duplicates sit next to each other and one pass down the stack finds them.

Either way there is real work. Removing duplicates is not a filter you apply as you go; it is a decision that needs the whole collection in view. That is why `DISTINCT` is a sort or a hash table, and why it costs memory and can spill to disk.

Now the second idea, which is the one people get wrong.

If someone hands you the cards **already stapled to meeting notes**, and a company that met you three times has three staples, then your box is not really a box of companies any more. Removing duplicates at the end gives the right list, but you did the work of handling three cards for a company you only needed once. The duplicates were manufactured by the stapling, and the honest fix is to stop stapling, not to tidy up afterwards.

That is a join fanning out rows, and a `DISTINCT` bolted on the end to hide it.

---

### The proper terms

#### DISTINCT applies to the whole select list

This is the most common misunderstanding. `DISTINCT` is not a function and it does not attach to the column that follows it:

```sql
SELECT DISTINCT city, country FROM Suppliers;
```

That returns distinct **pairs**, not distinct cities. Delhi appears once if it only ever appears with India, and twice if it appears with two different countries. The parentheses people instinctively write, `DISTINCT(city), country`, change nothing at all: they are just parentheses around an expression, and the `DISTINCT` still governs the entire row.

If you want distinct cities, select only the city.

#### DISTINCT against GROUP BY

For the plain case they are the same thing and most engines produce an identical plan:

```sql
SELECT DISTINCT department FROM Employee;
SELECT department FROM Employee GROUP BY department;
```

The difference appears the moment you want anything **computed**. `GROUP BY` creates groups you can aggregate over; `DISTINCT` only removes duplicate rows:

```sql
SELECT department, COUNT(*) FROM Employee GROUP BY department;   -- fine
-- DISTINCT cannot do this at all
```

So the rule is intent. Use `GROUP BY` when you are summarising. Use `DISTINCT` when you genuinely just want the duplicate rows gone and there is nothing to aggregate. Reaching for `DISTINCT` when you meant to group usually means a second query later to get the counts.

`GROUP BY` also runs before `HAVING`, so it can be filtered on an aggregate. `DISTINCT` runs after `SELECT`, so it cannot be filtered at all without wrapping the query.

#### COUNT(DISTINCT col) is a different question from COUNT(col)

```sql
COUNT(*)                  -- rows
COUNT(col)                -- rows where col is not null
COUNT(DISTINCT col)       -- distinct non-null values of col
```

`COUNT(DISTINCT ...)` is the expensive one, because it has to deduplicate before it can count, which means building a structure of every distinct value seen. On a high-cardinality column over a large table this is where a query's memory goes.

Several engines offer an approximate version when an exact answer is not needed: `APPROX_COUNT_DISTINCT` in SQL Server and Oracle, `approx_count_distinct` in Spark, HyperLogLog extensions in PostgreSQL. These trade a small error for a large memory saving, which is usually the right trade in a dashboard.

MySQL allows `COUNT(DISTINCT a, b)`, counting distinct combinations. Most other engines want `COUNT(DISTINCT (a, b))` with a row constructor, or a nested query.

#### Where DISTINCT runs

```text
FROM -> WHERE -> GROUP BY -> HAVING -> WINDOW -> SELECT -> DISTINCT -> ORDER BY -> LIMIT
```

Two consequences.

It runs **after** `SELECT`, so it deduplicates the output columns, including any expression you computed. Adding a column to the select list can therefore change how many rows `DISTINCT` returns, which surprises people: adding `id` to a `SELECT DISTINCT` makes every row unique and the `DISTINCT` pointless.

It runs **before** `ORDER BY`, which is why in strict modes you cannot order by a column that is not in the select list. The engine has already thrown away the information needed to sort by it.

#### The real problem: DISTINCT as a bandage on a join

This is what the question is usually driving at.

```sql
SELECT DISTINCT c.id, c.name
FROM Customer c
JOIN Orders o ON o.customer_id = c.id
WHERE o.status = 'open';
```

The intent is "customers with an open order". The join produces one row per **order**, so a customer with four open orders appears four times, and `DISTINCT` tidies that up at the end.

It gives the right answer and it does the wrong work. Every one of those duplicate rows was read, carried through the plan, and then thrown away during a sort. On a customer with thousands of orders that is thousands of rows materialised to produce one.

The honest version asks the question that was actually meant, which is existence rather than matching:

```sql
SELECT c.id, c.name
FROM Customer c
WHERE EXISTS (
  SELECT 1 FROM Orders o
  WHERE o.customer_id = c.id AND o.status = 'open'
);
```

`EXISTS` stops at the first matching order per customer. No fan-out, no duplicates to remove, and no `DISTINCT`. Most planners turn this into a semi join, which is precisely the operation the question describes.

The general rule worth carrying: **a `DISTINCT` that appeared because of a join is a semi join written badly.** When you find yourself adding one, check whether `EXISTS` expresses what you meant.

There is a second common cause, which is selecting columns you do not need. A `DISTINCT` over five columns when the question is about one will keep rows that differ only in a column nobody asked for.

#### Cost, and when it is free

`DISTINCT` is a sort or a hash aggregate, so it costs CPU and memory proportional to the input, and spills to disk when the input exceeds the working memory. In a plan it shows up as `HashAggregate`, `Unique`, `Sort Distinct` or similar.

It is close to free in one case: when an index already provides the column in sorted order, the engine can walk the index and skip equal neighbours without a separate sort. PostgreSQL shows this as a `Unique` over an `Index Scan`. So `SELECT DISTINCT indexed_column FROM t` can be cheap while `SELECT DISTINCT unindexed_column FROM t` is not.

#### Finding and removing duplicate rows

Finding them is a `GROUP BY` with a `HAVING`:

```sql
SELECT email, COUNT(*) FROM Users GROUP BY email HAVING COUNT(*) > 1;
```

Deleting all but one of each is the window function pattern, which is the portable modern answer:

```sql
WITH numbered AS (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY email ORDER BY created_at) AS rn
  FROM Users
)
DELETE FROM Users WHERE id IN (SELECT id FROM numbered WHERE rn > 1);
```

`PARTITION BY` names what counts as a duplicate, `ORDER BY` decides which copy survives, and anything numbered above 1 goes. The older self-join form, deleting rows whose id is greater than the minimum id for the same email, works too and is harder to extend to "keep the newest".

---

### In code

```sql
-- distinct pairs, not distinct cities
SELECT DISTINCT city, country FROM Suppliers;

-- distinct cities
SELECT DISTINCT city FROM Suppliers;

-- how many different subjects does each teacher cover
SELECT teacher_id, COUNT(DISTINCT subject_id) AS subjects
FROM Courses
GROUP BY teacher_id;

-- DISTINCT ON, a PostgreSQL extension: first row per key, by the ORDER BY
SELECT DISTINCT ON (customer_id) customer_id, id, created_at
FROM Orders
ORDER BY customer_id, created_at DESC;      -- newest order per customer
```

`DISTINCT ON` is PostgreSQL only and genuinely useful. The portable equivalent is `ROW_NUMBER` with a partition, filtered to 1, which is the same deduplication pattern as above.

---

### What they ask next

**"Is `DISTINCT(col)` different from `DISTINCT col`?"**
No. The parentheses are around the expression and have no special meaning. `DISTINCT` always applies to the whole select list, and writing it that way just makes the code misleading.

**"Which is faster, DISTINCT or GROUP BY?"**
For the same work, neither; the planner usually produces the same hash aggregate. Choose on intent: `GROUP BY` if you are aggregating, `DISTINCT` if you only want duplicates gone.

**"Does DISTINCT treat NULLs as equal?"**
Yes. `DISTINCT` keeps a single NULL, as do `GROUP BY` and `UNION`. This is the opposite of what `=` does and is one of the few places SQL folds NULLs together.

**"Why did adding a column change my row count?"**
Because `DISTINCT` applies to the entire row. A column that varies within what you thought was a duplicate makes those rows distinct. Adding a primary key to a `SELECT DISTINCT` makes it do nothing at all.

**"How do I get distinct values but keep the other columns?"**
That question has no answer until you say which of the other rows' values you want, which is exactly what `ROW_NUMBER` with a partition asks you to specify. If you genuinely do not care, that is worth noticing before you ship it.

**The common wrong answer** is that `DISTINCT` removes duplicates from a column. It removes duplicate **rows** from the result. The better answer also mentions the cost, and that a `DISTINCT` appearing after a join is usually a sign the join fanned out and `EXISTS` was the operation you wanted.

---

### Say this in the interview

*"DISTINCT removes duplicate rows from the result, and the important word is rows. It applies to the whole select list, not to the column that happens to follow it, so SELECT DISTINCT city, country gives distinct pairs rather than distinct cities. Writing DISTINCT with parentheses around one column changes nothing; it is still the whole row.*

*Mechanically it is a sort or a hash aggregate, because deciding whether a row is a duplicate needs the whole set in view. So it costs CPU and memory in proportion to the input and spills to disk if the input is large. The exception is when an index already supplies the column in order, where the engine can walk it and skip equal neighbours without a separate sort.*

*Against GROUP BY, for the plain case they are equivalent and usually produce the same plan. The difference is that GROUP BY forms groups you can aggregate over and filter with HAVING, while DISTINCT only removes duplicates and runs after SELECT, so it cannot be filtered without wrapping the query. I choose on intent: grouping if I am summarising, DISTINCT if there is genuinely nothing to compute.*

*Position in the evaluation order explains two surprises. It runs after SELECT, so adding a column can change the row count, and adding a key column makes it pointless. It runs before ORDER BY, which is why ordering by a column not in the select list is rejected in strict modes.*

*The part I would emphasise is that a DISTINCT appearing on a joined query is usually a warning sign. If I join customers to orders to find customers with an open order, the join produces one row per order and DISTINCT cleans up afterwards. The answer is right and the work is wrong, because every duplicate row was produced and carried through the plan before being discarded. What I actually meant was existence, not matching, so EXISTS is the correct form: it stops at the first match per customer, there is no fan-out, and the planner turns it into a semi join. So when I find myself reaching for DISTINCT after a join, I check whether EXISTS says what I meant.*

*For removing duplicate rows from a table, I use ROW_NUMBER partitioned by whatever defines a duplicate and ordered by whichever copy should survive, then delete everything numbered above one."*
