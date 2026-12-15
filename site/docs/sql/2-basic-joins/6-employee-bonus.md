---
id: 6-employee-bonus
title: "577. Employee Bonus"
description: "Where a condition goes when the join is outer, and the NULL that has to be asked for"
sidebar_position: 6
sidebar_class_name: sidebar-easy
---

<span className="badge badge--success margin-bottom--md">Easy</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Basic Joins</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">LEFT JOIN</span>

**Background:** [NULL and three-valued logic](../0-essentials/1-null-and-three-valued-logic.md) · [SQL join types](../../dbms-essential/5-sql-join-types.md)

> **Problem Statement:** `Employee` has `empId`, `name`, `supervisor` and `salary`. `Bonus` has `empId` and `bonus`, and not every employee is in it. Report the `name` and `bonus` of every employee whose bonus is **less than 1000**. An employee with no bonus row counts.

```text
Employee                                 Bonus            Output
+-------+--------+------------+--------+ +-------+-------+ +--------+-------+
| empId | name   | supervisor | salary | | empId | bonus | | name   | bonus |
+-------+--------+------------+--------+ +-------+-------+ +--------+-------+
| 3     | Brad   | null       | 4000   | | 2     | 500   | | Brad   | null  |
| 1     | John   | 3          | 1000   | | 4     | 2000  | | John   | null  |
| 2     | Dan    | 3          | 2000   | +-------+-------+ | Dan    | 500   |
| 4     | Thomas | 2          | 4000   |                   +--------+-------+
+-------+--------+------------+--------+
```

---

### Picture it

A payroll list and a shorter bonus list. You want everyone whose bonus is small, and **no bonus at all is the smallest bonus there is**, so people missing from the bonus list belong in the answer.

Everything here you have already seen: the `LEFT JOIN` from problem 1 of this section, and the `NULL` rule from [Find Customer Referee](../1-select/2-find-customer-referee.md). The reason this problem exists is that the two of them together catch people out, because the `NULL`s now come from the join rather than from the data.

---

### How to think about it

Start with the join. Brad and John are not in `Bonus` and are in the answer, so every employee must survive: `Employee` on the left, `LEFT JOIN`.

Then the filter, which is where it goes wrong:

```sql
WHERE b.bonus < 1000          -- wrong, loses Brad and John
```

After the join, Brad and John have `bonus = NULL`. `NULL < 1000` is `NULL`, not true, and `WHERE` keeps only what is true. Both vanish. The `LEFT JOIN` did its job and the `WHERE` undid it immediately, which is exactly the trap flagged at the end of problem 1.

So the `NULL` has to be asked for by name:

```sql
WHERE b.bonus < 1000 OR b.bonus IS NULL
```

An alternative, since `bonus` is non-negative:

```sql
WHERE IFNULL(b.bonus, 0) < 1000
```

This is correct, and it is the more defensible use of `IFNULL` than the one in Find Customer Referee, because `0` is a genuinely meaningful stand-in here: having no bonus really is having a bonus of zero for the purpose of this question. Even so, `IS NULL` says plainly that the employee has no bonus row rather than a bonus of zero, and those are different facts about the world. Prefer it.

One thing the query must **not** do is replace the null in the output. The expected answer shows `null` in the bonus column for Brad and John, so the `SELECT` passes `b.bonus` straight through. The substitution, if you use one, belongs in the filter only.

---

### Walking through the example

| employee | bonus after the join | `< 1000`? | `IS NULL`? | in? |
|---|---|---|---|---|
| Brad | NULL | NULL | true | **yes**, bonus null |
| John | NULL | NULL | true | **yes**, bonus null |
| Dan | 500 | true | false | **yes**, bonus 500 |
| Thomas | 2000 | false | false | no |

Three rows. Thomas is the only employee excluded, and he is excluded on the data rather than on the join.

---

### The query

```sql
SELECT e.name, b.bonus
FROM Employee e
LEFT JOIN Bonus b
  ON e.empId = b.empId
WHERE b.bonus < 1000
   OR b.bonus IS NULL;
```

---

### What the database actually does

Outer join, then filter. The thing worth internalising is **where a condition can go and what that changes**, because for an outer join `ON` and `WHERE` are not interchangeable:

```sql
-- A: in WHERE. Filters the joined result. Unmatched rows must be rescued with IS NULL.
LEFT JOIN Bonus b ON e.empId = b.empId
WHERE b.bonus < 1000 OR b.bonus IS NULL

-- B: in ON. Changes what counts as a match. Every employee survives regardless,
--    but an employee whose bonus is 2000 survives with bonus NULL.
LEFT JOIN Bonus b ON e.empId = b.empId AND b.bonus < 1000
```

B returns four rows, including Thomas with a null bonus, because the condition stopped his bonus row from matching rather than removing him. That is a different question's answer. Both are valid SQL and neither errors, so this is a correctness decision you have to make deliberately every time you put a condition near an outer join.

The rule that makes it easy to remember: **`ON` decides what joins, `WHERE` decides what survives.** For an inner join the distinction does not matter, because a row removed either way is gone. For an outer join it decides whether an unmatched row comes back with nulls or does not come back at all.

---

### Remember this

A `WHERE` condition on the right table's columns quietly converts a `LEFT JOIN` into an inner join, because `NULL` fails every comparison. Rescue the unmatched rows with an explicit `IS NULL`, or move the condition into `ON` if what you meant was to change the match rather than filter the result. `ON` decides what joins, `WHERE` decides what survives.
