---
id: 3-project-employees-i
title: "1075. Project Employees I"
description: "A plain average over a join, and the composite key that keeps it from double counting"
sidebar_position: 3
sidebar_class_name: sidebar-easy
---

<span className="badge badge--success margin-bottom--md">Easy</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Aggregate Functions</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">AVG</span>

**Background:** [NULL and three-valued logic](../0-essentials/1-null-and-three-valued-logic.md) · [WHERE vs HAVING](../../dbms-essential/4-where-vs-having.md) · [primary, unique and foreign keys](../../dbms-essential/2-primary-unique-foreign-key.md)

> **Problem Statement:** `Project` has `project_id` and `employee_id`, keyed on both. `Employee` has `employee_id`, `name` and `experience_years`. Report the **average experience years of all the employees for each project**, rounded to 2 digits.

```text
Project                      Employee                                 Output
+------------+-------------+ +-------------+--------+------------+   +------------+---------------+
| project_id | employee_id | | employee_id | name   | experience |   | project_id | average_years |
+------------+-------------+ +-------------+--------+------------+   +------------+---------------+
| 1          | 1           | | 1           | Khaled | 3          |   | 1          | 2.00          |
| 1          | 2           | | 2           | Ali    | 2          |   | 2          | 2.50          |
| 1          | 3           | | 3           | John   | 1          |   +------------+---------------+
| 2          | 1           | | 4           | Doe    | 2          |
| 2          | 4           | +-------------+--------+------------+
+------------+-------------+
```

---

### Picture it

A staffing sheet listing which people are on which project, and a personnel file holding each person's years of experience. For each project, average the experience of the people on it.

After [Average Selling Price](../3-aggregate-functions/2-average-selling-price.md), the useful question to ask is whether this average needs weighting too. It does not, and the reason is worth being able to state: every employee counts once, so every value being averaged has weight 1. A weighted average is only needed when the things you are averaging stand for different numbers of underlying items.

---

### How to think about it

The staffing sheet carries ids and not experience, so the experience has to be fetched: a join on `employee_id`, inner, since every assignment names a real employee and a project with nobody on it has no rows to average.

Then group by project and average.

```sql
SELECT project_id, ROUND(AVG(e.experience_years), 2) AS average_years
FROM Project p
JOIN Employee e ON p.employee_id = e.employee_id
GROUP BY project_id;
```

The part worth pausing on is **why this cannot double count**, because that is the usual way a join plus an aggregate goes wrong.

`Project` is keyed on `(project_id, employee_id)`, so a person appears at most once per project. `Employee` is keyed on `employee_id`, so each id matches exactly one personnel row. One assignment row produces exactly one joined row, so the average is over the right number of values.

Change either of those and the answer breaks silently. If `Employee` listed somebody twice, their experience would be counted twice and the average would drift towards them. **Before you trust an aggregate over a join, check that the join cannot multiply rows**, and the primary keys are where you check it. This is the same reasoning as [Product Sales Analysis I](../2-basic-joins/2-product-sales-analysis-i.md), now mattering more, because a duplicated row in a plain `SELECT` is visible and a duplicated row inside an `AVG` is not.

`ROUND(x, 2)` gives the two digits asked for, and it is also what turns `2` into `2.00`. Without it, project 1's exact average of 2 would print as `2`, and the grader wants `2.00`. Rounding is formatting as well as arithmetic.

---

### Walking through the example

**Project 1** has employees 1, 2 and 3, with 3, 2 and 1 years.

```text
(3 + 2 + 1) / 3 = 2.00
```

**Project 2** has employees 1 and 4, with 3 and 2 years.

```text
(3 + 2) / 2 = 2.50
```

Employee 1 is on both projects and contributes to both averages. That is correct, and it is a good illustration of what grouping does: the same source row can feed several groups when it joins into several, and the groups are independent of each other.

---

### The query

```sql
SELECT p.project_id,
       ROUND(AVG(e.experience_years), 2) AS average_years
FROM Project p
JOIN Employee e
  ON p.employee_id = e.employee_id
GROUP BY p.project_id;
```

---

### What the database actually does

Join on a primary key, group, average.

`AVG` is computed in one pass: the engine keeps a running sum and a running count per group and divides at the end. It does not store the values, which is why `AVG`, `SUM`, `COUNT`, `MIN` and `MAX` all use memory proportional to the **number of groups** rather than the number of rows. That is also why `COUNT(DISTINCT x)` is the expensive one in that family: it has to remember which values it has seen, so its memory grows with the data.

The grouping itself is done one of two ways:

- **Hash aggregate.** A hash table keyed by `project_id`, each entry holding the running sum and count. One pass, memory proportional to the group count. The usual choice.
- **Sort aggregate.** Sort by `project_id`, then walk through emitting a result each time the key changes. Needed when the groups will not fit in memory, and free when the rows arrive sorted already, for example from an index scan on the grouping column.

Worth remembering from [Confirmation Rate](../2-basic-joins/9-confirmation-rate.md): **`AVG` ignores nulls.** If an employee had a null `experience_years`, they would be excluded from the average entirely rather than counted as zero, and the divisor would shrink accordingly. That is usually the behaviour you want, and it is never the behaviour you want silently, so it is worth knowing which columns in your data can be null.

---

### Remember this

Check the primary keys before putting an aggregate over a join: a duplicated row changes an average without showing you anything. A plain `AVG` is right when every value counts once, and a weighted average is only needed when the values stand for different quantities. `ROUND` is formatting as well as arithmetic, and it is what makes `2` print as `2.00`.
