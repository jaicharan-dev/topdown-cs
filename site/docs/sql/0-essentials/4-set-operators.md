---
id: 4-set-operators
title: "UNION, INTERSECT and EXCEPT"
description: "Stacking result sets rather than joining them, and why the missing word ALL is usually a sort you did not ask for"

sidebar_position: 4
sidebar_class_name: sidebar-easy
---

<span className="badge badge--success margin-bottom--md">Easy</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">SQL Essentials</span>

> **Interview Question:** "What is the difference between `UNION` and `UNION ALL`, and which is faster? What do `INTERSECT` and `EXCEPT` do? What rules must the two queries satisfy, and where does `ORDER BY` go?"

---

### Picture it

Two guest lists for the same party, written by two people.

**Stack them.** Put the second list under the first. You now have every name from both, and anyone both people invited appears twice. That is `UNION ALL`. It is pure stacking and costs nothing beyond reading both lists.

**Stack them and tidy up.** Same thing, but now go through the combined list and cross out repeats. You get each name once. That is `UNION`. Notice the extra work: to know whether a name is a repeat you have to compare it against everything already seen, which means sorting the list or building an index of it as you go.

**Only the names on both lists.** That is `INTERSECT`.

**Names on the first list that are not on the second.** That is `EXCEPT`, called `MINUS` in Oracle.

A join puts two tables **side by side**, matching rows. A set operator puts two results **one above the other**, matching columns. That is the whole distinction, and it is why the rules are about column count and type rather than about keys.

---

### The proper terms

#### UNION removes duplicates, UNION ALL does not

```sql
SELECT city FROM Suppliers
UNION
SELECT city FROM Customers;        -- each city once

SELECT city FROM Suppliers
UNION ALL
SELECT city FROM Customers;        -- every row, repeats kept
```

`UNION` is defined as `UNION ALL` followed by duplicate removal. Duplicate removal is not free: the engine must sort the combined result or build a hash table over it, which costs CPU, memory, and a spill to disk if the result is large.

So `UNION ALL` is faster, always, and the difference grows with the row count. **Use `UNION ALL` unless you actually need deduplication.** If the two inputs cannot overlap by construction, as with "orders from 2024" and "orders from 2025", plain `UNION` makes the engine prove something you already knew, and you pay a sort for it.

This is the most common easy win in a slow query that contains the word UNION.

#### The rules the two queries must satisfy

1. **Same number of columns** in every branch.
2. **Compatible types**, position by position. Not identical, but implicitly convertible. An `INT` and a `BIGINT` are fine; an `INT` and a `DATE` are not.
3. Column **names come from the first branch**. The others are ignored, which is why aliasing the first one is the way to name the output.

```sql
SELECT id, name       AS label FROM Products
UNION ALL
SELECT id, department AS dept  FROM Teams;    -- output columns are id, label
```

Order matters positionally, not by name. If the second branch lists its columns in a different order, SQL will happily pair `name` with `created_at` as long as the types allow it, and you get silent nonsense. Writing explicit column lists in the same order in both branches is the defence.

#### INTERSECT and EXCEPT

```sql
SELECT id FROM ActiveUsers
INTERSECT
SELECT id FROM PayingUsers;        -- ids in both

SELECT id FROM ActiveUsers
EXCEPT
SELECT id FROM PayingUsers;        -- active but not paying
```

Both remove duplicates by default, exactly as `UNION` does. Both have `ALL` variants in the standard, `INTERSECT ALL` and `EXCEPT ALL`, which use multiset semantics: a row appearing three times on the left and twice on the right appears once in `EXCEPT ALL` and twice in `INTERSECT ALL`. PostgreSQL supports these; many engines do not.

`EXCEPT` is **not** symmetric. `A EXCEPT B` is not `B EXCEPT A`.

Portability: Oracle calls `EXCEPT` by the name `MINUS`. MySQL only gained `INTERSECT` and `EXCEPT` in version 8.0.31, so older MySQL needs the join-based equivalents:

```sql
-- INTERSECT without INTERSECT
SELECT DISTINCT a.id FROM A a JOIN B b ON a.id = b.id;

-- EXCEPT without EXCEPT
SELECT DISTINCT a.id FROM A a LEFT JOIN B b ON a.id = b.id WHERE b.id IS NULL;
-- or NOT EXISTS, which is safer against NULLs
```

#### NULLs compare as equal here

Set operators are one of the places where SQL treats two NULLs as **the same**, alongside `GROUP BY` and `DISTINCT`. So `UNION` collapses duplicate NULL rows into one, and `INTERSECT` matches a NULL against a NULL.

This is the opposite of what `=` does, and the opposite of what `NOT IN` does, which is why `EXCEPT` is often a safer way to express "rows in A not in B" than `NOT IN` when NULLs are possible.

#### ORDER BY belongs to the whole statement

There is one `ORDER BY`, it goes at the very end, and it sorts the combined result:

```sql
SELECT name, 1 AS sort_group FROM Managers
UNION ALL
SELECT name, 2 FROM Staff
ORDER BY sort_group, name;         -- managers first, then staff, each alphabetical
```

You cannot put `ORDER BY` on an individual branch and expect it to mean anything, because the branches are combined before any ordering happens. If you need to order a branch for `LIMIT` purposes, wrap it in a subquery or CTE.

That `sort_group` constant is a useful trick: adding a literal column gives you control over which block comes first, which the set operators do not otherwise guarantee.

#### Precedence

`INTERSECT` binds tighter than `UNION` and `EXCEPT`, which are equal and evaluate left to right. So:

```sql
A UNION B INTERSECT C      -- means  A UNION (B INTERSECT C)
```

Use parentheses. Nobody reading your query remembers this rule, including you in six months.

---

### In code

Where set operators genuinely beat the alternative.

```sql
-- Unpivot: turn columns into rows
SELECT id, 'email' AS channel, email AS value FROM Contacts WHERE email IS NOT NULL
UNION ALL
SELECT id, 'phone', phone FROM Contacts WHERE phone IS NOT NULL
UNION ALL
SELECT id, 'fax',   fax   FROM Contacts WHERE fax   IS NOT NULL;

-- Counting two different things in one result
SELECT 'Low Salary'  AS category, COUNT(*) FROM Accounts WHERE income < 20000
UNION ALL
SELECT 'Average Salary',          COUNT(*) FROM Accounts WHERE income BETWEEN 20000 AND 50000
UNION ALL
SELECT 'High Salary',             COUNT(*) FROM Accounts WHERE income > 50000;

-- Both directions of a symmetric relationship, so each person's friends
-- are counted whichever column they appear in
SELECT requester_id AS id FROM RequestAccepted
UNION ALL
SELECT accepter_id       FROM RequestAccepted;
```

That last shape is worth internalising. When a table stores a pair and the relationship runs both ways, `UNION ALL` of the two columns turns one two-column table into one single-column list you can simply `GROUP BY`. It replaces an awkward `OR` across two columns with a straightforward count.

A note on the counting example: if a category can have zero rows, this returns zero correctly because `COUNT(*)` over no rows is 0. The same query written with `GROUP BY` over a `CASE` would **omit** the empty category entirely, which is a different and usually wrong answer. Set operators give you a guaranteed row per branch.

**When UNION beats OR.** Occasionally an `OR` across two different indexed columns stops the optimiser using either index, and splitting it into two indexed queries joined by `UNION` lets each branch seek:

```sql
-- may scan
SELECT * FROM Orders WHERE customer_id = 7 OR promo_code = 'X';

-- each branch can use its own index
SELECT * FROM Orders WHERE customer_id = 7
UNION
SELECT * FROM Orders WHERE promo_code = 'X';
```

`UNION` rather than `UNION ALL` here, because a row matching both conditions would otherwise appear twice. Measure before adopting it; many planners now do this rewrite themselves as an index merge.

---

### What they ask next

**"Which is faster, UNION or UNION ALL?"**
`UNION ALL`, because `UNION` adds a deduplication pass that sorts or hashes the whole combined result. Reach for `UNION ALL` by default and only use `UNION` when duplicates are genuinely possible and genuinely unwanted.

**"Can the branches have different column names?"**
Yes. Names are taken from the first branch; the rest are ignored. Only the count and the types must line up, and they line up by position.

**"How does UNION treat NULL?"**
As a normal value for duplicate removal, so two NULL rows collapse into one. This is the same behaviour as `GROUP BY` and `DISTINCT`, and the opposite of `=`.

**"What is the difference between EXCEPT and NOT IN?"**
`EXCEPT` compares whole rows, removes duplicates, and treats NULLs as equal, so it is safe. `NOT IN` compares one expression against a list and returns nothing at all if that list contains a NULL. For "in A but not in B", `EXCEPT` or `NOT EXISTS` are the reliable choices.

**"Does UNION guarantee any ordering?"**
No. Without `ORDER BY` the order is whatever the execution plan produces, and it can change between runs. If order matters, say so explicitly, and a literal sort column is the way to keep the blocks apart.

**The common wrong answer** is "UNION joins two tables". It does not join anything. A join is horizontal and matches rows by a condition; a set operator is vertical and matches columns by position. Getting that distinction out first makes the rest of the answer obvious.

---

### Say this in the interview

*"Set operators combine two result sets vertically, where a join combines them horizontally. The branches must have the same number of columns with compatible types matched by position, and the output takes its column names from the first branch.*

*UNION removes duplicates, UNION ALL does not. UNION is defined as UNION ALL plus a deduplication step, and that step costs a sort or a hash over the whole combined result, with a possible spill to disk. So UNION ALL is strictly faster and I treat it as the default, switching to UNION only when duplicates are both possible and unwanted. If the inputs cannot overlap by construction, using UNION makes the engine pay to prove something I already know.*

*INTERSECT returns rows in both, EXCEPT returns rows in the first and not the second, and EXCEPT is not symmetric. Both deduplicate by default and both have ALL variants with multiset semantics, though support varies. Oracle calls EXCEPT MINUS, and MySQL only added both in 8.0.31, so on older MySQL I would write the join equivalents, an inner join for INTERSECT and a LEFT JOIN with IS NULL or NOT EXISTS for EXCEPT.*

*One detail worth knowing is that set operators treat NULLs as equal for the purposes of matching and deduplication, the same as GROUP BY and DISTINCT, and unlike the equals operator. That makes EXCEPT a safer way to express "in A but not in B" than NOT IN, which collapses to no rows if the list contains a NULL.*

*ORDER BY applies to the whole statement and goes at the end; a branch cannot be ordered on its own because ordering happens after the branches are combined. If I need the blocks in a specific order I add a literal sort column to each branch, because the set operators guarantee no ordering otherwise. And INTERSECT binds tighter than UNION and EXCEPT, so I parenthesise rather than rely on it.*

*Where I actually reach for them: unpivoting columns into rows, producing a guaranteed row per category where a GROUP BY over a CASE would omit the empty ones, and flattening a symmetric pair table so that both columns become one list I can group over."*
