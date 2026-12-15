---
id: 1-employees-whose-manager-left-the-company
title: "1978. Employees Whose Manager Left the Company"
description: "A dangling foreign key, and why NOT IN is the wrong instinct when nulls are about"
sidebar_position: 1
sidebar_class_name: sidebar-easy
---

<span className="badge badge--success margin-bottom--md">Easy</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Subqueries</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">NOT IN</span>

**Background:** [CTEs vs subqueries](../../dbms-additional/25-cte-vs-subquery.md) · [SQL join types](../../dbms-essential/5-sql-join-types.md) · [primary, unique and foreign keys](../../dbms-essential/2-primary-unique-foreign-key.md)

> **Problem Statement:** `Employees` has `employee_id`, `name`, `manager_id` and `salary`. When a manager leaves, their row is deleted but their reports keep the old `manager_id`. Find the ids of employees whose salary is **strictly less than 30000** and **whose manager has left**. Order by `employee_id`.

```text
Input:                                        Output:
+-------------+-----------+------------+------+ +-------------+
| employee_id | name      | manager_id | sal  | | employee_id |
+-------------+-----------+------------+------+ +-------------+
| 3           | Mila      | 9          | 60301| | 11          |
| 12          | Antonella | null       | 31000| +-------------+
| 13          | Emery     | null       | 67084|
| 1           | Kalel     | 11         | 21241|
| 9           | Mikaela   | null       | 50937|
| 11          | Joziah    | 6          | 28485|
+-------------+-----------+------------+------+
```

---

### Picture it

An org chart with broken links. Somebody left, their row was deleted, and nothing updated the people who pointed at them. Their `manager_id` now names an employee that does not exist.

This is a **dangling foreign key**, which a real database would prevent with a foreign key constraint. The question is what it looks like after the fact, and finding it is an anti join: rows pointing at something absent.

---

### How to think about it

Two conditions, and the salary one is easy: `salary < 30000`, strictly, so exactly 30000 does not qualify.

The manager condition is the anti join from [Customer Who Visited but Did Not Make Any Transactions](../2-basic-joins/3-customer-who-visited-but-did-not-make-any-transactions.md): keep the employees whose `manager_id` matches no employee's `employee_id`.

```sql
WHERE salary < 30000
  AND manager_id NOT IN (SELECT employee_id FROM Employees)
```

and this is where the problem justifies itself. **That query returns nothing.**

The reason is the `NOT IN` trap, flagged earlier and now actually firing. `employee_id` is a primary key and never null, so the subquery itself is safe. The problem is the **outer** column: employees 12, 13 and 9 have `manager_id` of `NULL`. For those rows, `NULL NOT IN (...)` evaluates to `NULL` rather than true, so they are discarded, which is correct since they have no manager to have left. That part is harmless.

What is not harmless is the version people write when they filter the subquery differently, or when the referenced column is nullable: **a single `NULL` anywhere in the `NOT IN` list makes the whole expression `NULL` for every row**, and the query returns an empty result with no error. Asking whether 11 is not among `{3, 12, NULL, ...}` cannot be answered true, because the unknown might be 11.

Three ways to write it safely:

```sql
-- NOT EXISTS: unaffected by nulls on either side
AND NOT EXISTS (SELECT 1 FROM Employees m WHERE m.employee_id = e.manager_id)

-- LEFT JOIN plus IS NULL: the classic anti join
LEFT JOIN Employees m ON m.employee_id = e.manager_id
WHERE m.employee_id IS NULL

-- NOT IN, guarded
AND manager_id NOT IN (SELECT employee_id FROM Employees WHERE employee_id IS NOT NULL)
```

The first two are the ones to use. The habit worth forming is simply: **reach for `NOT EXISTS`, not `NOT IN`.** They mean the same thing when no nulls are involved, and only one of them stays correct when they are.

Note that `manager_id IS NULL` employees are correctly excluded by all three. An employee with no manager does not have a manager who left.

---

### Walking through the example

Existing employee ids: `{3, 12, 13, 1, 9, 11}`.

| employee | salary | < 30000? | manager_id | manager exists? | in? |
|---|---|---|---|---|---|
| 3 Mila | 60,301 | no | 9 | yes | no |
| 12 Antonella | 31,000 | no | NULL | no manager | no |
| 13 Emery | 67,084 | no | NULL | no manager | no |
| 1 Kalel | 21,241 | **yes** | 11 | **yes**, Joziah | no |
| 9 Mikaela | 50,937 | no | NULL | no manager | no |
| 11 Joziah | 28,485 | **yes** | 6 | **no**, id 6 absent | **yes** |

Only Joziah. Two employees pass the salary test and only one of them has a missing manager, which is the pairing the example is built on: Kalel is poor but well managed, Joziah is poor and abandoned.

Manager id 6 appears in the `manager_id` column and nowhere in `employee_id`, which is the dangling reference.

---

### The query

```sql
SELECT employee_id
FROM Employees e
WHERE salary < 30000
  AND manager_id IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM Employees m
    WHERE m.employee_id = e.manager_id
  )
ORDER BY employee_id;
```

The `manager_id IS NOT NULL` is strictly redundant with `NOT EXISTS`, since a null never matches anything and the row would be kept. It is there because the question is about employees whose manager left, and someone with no manager is a different case that happens to be excluded by the same arithmetic. Saying it is cheaper than re-deriving it.

---

### What the database actually does

Filter by salary, then for each surviving row probe the primary key index for the manager. `employee_id` is the primary key, so each probe is a seek, and `NOT EXISTS` stops at the first match, which for a key is immediately.

The reason `NOT EXISTS` is usually at least as fast as `NOT IN` is that it can be executed as an **anti semi join**: for each outer row, look for one match and reject the row if found. `NOT IN` with a nullable column cannot be optimised that way, because the engine has to also determine whether any null exists in the list, which is extra work on top of worse semantics.

`SELECT 1` inside the `EXISTS` is conventional. The column list is never evaluated, because `EXISTS` only asks whether a row was produced, so `SELECT 1`, `SELECT *` and `SELECT employee_id` all perform identically. Writing `1` signals that the value is unused.

The underlying lesson is about the schema rather than the query. A `FOREIGN KEY (manager_id) REFERENCES Employees(employee_id)` would make this situation impossible: the delete would either be refused, or cascade, or set the reports' `manager_id` to null, depending on the `ON DELETE` clause. The problem is constructed on a table lacking that constraint, and every such table eventually needs a query like this one to find the damage.

---

### Remember this

Prefer `NOT EXISTS` to `NOT IN`. They agree when no nulls are present, and when one appears, `NOT IN` returns an empty result with no error at all. A reference to a row that no longer exists is a dangling foreign key, and finding them is an anti join: `NOT EXISTS`, or a `LEFT JOIN` with `IS NULL` on the right side's key.
