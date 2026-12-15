---
id: 1-replace-employee-id-with-the-unique-identifier
title: "1378. Replace Employee ID With The Unique Identifier"
description: "The first LEFT JOIN, and which table you put on the left deciding who survives"
sidebar_position: 1
sidebar_class_name: sidebar-easy
---

<span className="badge badge--success margin-bottom--md">Easy</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Basic Joins</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">LEFT JOIN</span>

**Background:** [SQL join types](../../dbms-essential/5-sql-join-types.md) · [primary, unique and foreign keys](../../dbms-essential/2-primary-unique-foreign-key.md)

> **Problem Statement:** `Employees` holds `id` and `name`. `EmployeeUNI` holds `id` and `unique_id`, but not every employee has one. Show the `unique_id` of each user. **If a user has no unique id, show null.** Return `unique_id` and `name`.

```text
Employees            EmployeeUNI           Output
+----+----------+    +----+-----------+    +-----------+----------+
| id | name     |    | id | unique_id |    | unique_id | name     |
+----+----------+    +----+-----------+    +-----------+----------+
| 1  | Alice    |    | 3  | 1         |    | null      | Alice    |
| 7  | Bob      |    | 11 | 2         |    | null      | Bob      |
| 11 | Meir     |    | 90 | 3         |    | 2         | Meir     |
| 90 | Winston  |    | 3  | 1         |    | 3         | Winston  |
| 3  | Jonathan |    +----+-----------+    | 1         | Jonathan |
+----+----------+                          +-----------+----------+
```

---

### Picture it

Two lists on two clipboards. One has every employee. The other has the badge numbers that have been issued so far, and it is shorter, because some people have not collected a badge.

You are asked to produce the full staff list with a badge number next to each name, and a blank where there is no badge. **The staff list is the thing that must come out whole.** That single sentence decides the entire query.

---

### How to think about it

A join matches rows from two tables using a condition. The question is what happens to a row that finds no match, and that is what the join types are for:

- **`INNER JOIN`** keeps only rows that matched. Alice and Bob would disappear.
- **`LEFT JOIN`** keeps **every row of the left table**, matched or not. Unmatched ones get `NULL` in the right table's columns.
- **`RIGHT JOIN`** does the same for the right table.
- **`FULL OUTER JOIN`** keeps everything from both sides.

The question says to show null for an employee without a unique id, which is precisely the behaviour of a `LEFT JOIN` with `Employees` on the left. You do not have to write anything to produce those nulls; **the join type produces them**, and that is the idea to take away.

So the shape is:

```sql
FROM Employees e
LEFT JOIN EmployeeUNI u ON e.id = u.id
```

Read it as a sentence: start from every employee, and attach their unique id where one exists.

The aliases `e` and `u` are not decoration. Both tables have a column called `id`, and once two tables are in play, a bare `id` is ambiguous and the engine will refuse it. Qualifying every column with its table makes the query say which one it means, and keeps saying it when somebody adds a column later.

**Which table goes on the left is the decision.** Swap them and you get every badge with a name attached, which silently drops Alice and Bob. The left table is the one whose rows must all survive.

---

### Walking through the example

| employee | match in EmployeeUNI? | unique_id |
|---|---|---|
| 1 Alice | none | **NULL** |
| 7 Bob | none | **NULL** |
| 11 Meir | yes, 2 | 2 |
| 90 Winston | yes, 3 | 3 |
| 3 Jonathan | yes, 1 | 1 |

Five employees in, five rows out. A `LEFT JOIN` never loses a left row, and that is worth stating as a rule because it is the fastest way to sanity check one: **if the output has fewer rows than the left table, the join is not doing what you think.**

The reverse is also worth knowing. A `LEFT JOIN` can produce *more* rows than the left table, if a left row matches several right rows. Here it cannot, because `unique_id` is unique per employee, but in general a join multiplies.

---

### The query

```sql
SELECT u.unique_id, e.name
FROM Employees e
LEFT JOIN EmployeeUNI u
  ON e.id = u.id;
```

---

### What the database actually does

It reads the left table and, for each row, finds the matching rows on the right. How it finds them is the optimiser's choice between three strategies, and these three are worth knowing by name because they come up in every slow-query conversation:

- **Nested loop.** For each left row, look up the right table. Fast when the right side is small or there is an index on `EmployeeUNI.id` to seek into. Bad when neither holds, because it is a scan per row.
- **Hash join.** Build a hash table of the smaller side in memory, then stream the larger side past it. The usual choice for large unindexed joins.
- **Merge join.** Sort both sides by the join key and walk them in step. Good when both are already sorted, for example when the key is indexed on both sides.

The `LEFT` part changes the result rather than the strategy: whichever of the three runs, a left row that found nothing is emitted once with nulls instead of being dropped.

A detail that catches people out later: a condition in the `ON` clause and the same condition in `WHERE` behave differently for an outer join. `ON` decides what counts as a match, so a non-matching left row still comes through with nulls. `WHERE` runs after the join and filters the result, so it can delete those null rows and quietly turn a `LEFT JOIN` back into an inner one. Nothing here depends on it, but it is the most common way a correct looking outer join goes wrong.

---

### Remember this

`INNER JOIN` keeps matches, `LEFT JOIN` keeps every row of the left table and fills the rest with nulls. The table that must come out whole goes on the left. Alias both tables and qualify every column, because a shared column name is ambiguous. Filter an outer join in `ON`, not `WHERE`, or you turn it back into an inner join.
