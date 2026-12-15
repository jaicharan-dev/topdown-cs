---
id: 7-department-top-three-salaries
title: "185. Department Top Three Salaries"
description: "Top n per group where n counts distinct values, which is what DENSE_RANK is for"
sidebar_position: 7
sidebar_class_name: sidebar-hard
---

<span className="badge badge--danger margin-bottom--md">Hard</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Subqueries</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">DENSE_RANK</span>

**Background:** [ROW_NUMBER vs RANK vs DENSE_RANK](../../dbms-additional/23-rank-vs-dense-rank-vs-row-number.md) · [second highest salary without LIMIT](../../dbms-additional/22-second-highest-salary-without-limit.md) · [CTEs vs subqueries](../../dbms-additional/25-cte-vs-subquery.md)

> **Problem Statement:** `Employee` has `id`, `name`, `salary` and `departmentId`. `Department` has `id` and `name`. A **high earner** in a department is an employee whose salary is among the **top three unique salaries** for that department. Find the high earners in each department.

```text
Employee                              Department     Output
+----+-------+--------+--------------+ +----+-------+ +------------+----------+--------+
| id | name  | salary | departmentId | | id | name  | | Department | Employee | Salary |
+----+-------+--------+--------------+ +----+-------+ +------------+----------+--------+
| 1  | Joe   | 85000  | 1            | | 1  | IT    | | IT         | Max      | 90000  |
| 2  | Henry | 80000  | 2            | | 2  | Sales | | IT         | Joe      | 85000  |
| 3  | Sam   | 60000  | 2            | +----+-------+ | IT         | Randy    | 85000  |
| 4  | Max   | 90000  | 1            |                | IT         | Will     | 70000  |
| 5  | Janet | 69000  | 1            |                | Sales      | Henry    | 80000  |
| 6  | Randy | 85000  | 1            |                | Sales      | Sam      | 60000  |
| 7  | Will  | 70000  | 1            |                +------------+----------+--------+
+----+-------+--------+--------------+
```

---

### Picture it

A payroll, department by department, and you want the top of each. The whole difficulty is in the phrase **top three unique salaries**, which is not the same as the top three employees.

Two people on 85000 occupy **one** salary level between them, not two. So a department can return more than three employees, and the IT department here returns four.

---

### How to think about it

This is top n per group, the pattern from [Immediate Food Delivery II](../3-aggregate-functions/7-immediate-food-delivery-ii.md) and [Product Sales Analysis III](../4-sorting-and-grouping/3-product-sales-analysis-iii.md), with the hardest of the three ranking behaviours. The three window functions differ exactly in how they treat ties, and here that difference decides the answer:

For IT's salaries `90000, 85000, 85000, 70000, 69000`:

| salary | `ROW_NUMBER` | `RANK` | `DENSE_RANK` |
|---|---|---|---|
| 90000 | 1 | 1 | 1 |
| 85000 | 2 | 2 | 2 |
| 85000 | 3 | **2** | **2** |
| 70000 | 4 | **4** | **3** |
| 69000 | 5 | 5 | 4 |

Filtering each at `<= 3`:

- **`ROW_NUMBER`** gives Max, Joe, Randy. It drops Will, who earns the third-highest distinct salary. Wrong.
- **`RANK`** gives Max, Joe, Randy. Will is at rank 4 because the tie consumed a slot. Wrong, and wrong for a subtler reason.
- **`DENSE_RANK`** gives Max, Joe, Randy **and** Will. Correct.

The distinction, now complete:

> `ROW_NUMBER` numbers **rows**. `RANK` numbers rows but ties share a number and the next one skips. `DENSE_RANK` numbers **distinct values**, so nothing is skipped.

"Top three unique salaries" is a statement about distinct values, which is precisely what `DENSE_RANK` counts. Reading a question for which of the three it means is the actual skill, and it is why this is the hard one in the list despite the query being short.

`PARTITION BY departmentId` restarts the ranking per department, so Sales is ranked independently and its two employees are both within the top three unique salaries there.

---

### Walking through the example

**IT**, department 1. Distinct salaries descending: `90000`, `85000`, `70000`, `69000`.

| employee | salary | dense rank | high earner? |
|---|---|---|---|
| Max | 90000 | 1 | **yes** |
| Joe | 85000 | 2 | **yes** |
| Randy | 85000 | 2 | **yes** |
| Will | 70000 | **3** | **yes** |
| Janet | 69000 | 4 | no |

Four employees from one department, which is the result that tells you the ranking function is right. Janet misses by 1000 and by one rank.

**Sales**, department 2. Distinct salaries: `80000`, `60000`. Only two exist, both within the top three, so Henry and Sam both qualify. A department with fewer than three salary levels returns everyone, which the comparison handles without a special case.

---

### The query

```sql
SELECT d.name AS Department,
       e.name AS Employee,
       e.salary AS Salary
FROM (
  SELECT name, salary, departmentId,
         DENSE_RANK() OVER (PARTITION BY departmentId
                            ORDER BY salary DESC) AS rnk
  FROM Employee
) e
JOIN Department d ON d.id = e.departmentId
WHERE e.rnk <= 3;
```

The window runs before the join, which is deliberate: ranking is per department and `departmentId` is already on the employee row, so pulling in the department name first would make the engine carry it through the sort for nothing. Join last, when the rows have been narrowed to the high earners.

Without window functions, the same thing is a correlated count of how many distinct higher salaries exist in the department:

```sql
WHERE (SELECT COUNT(DISTINCT e2.salary)
       FROM Employee e2
       WHERE e2.departmentId = e.departmentId
         AND e2.salary > e.salary) < 3
```

This says "fewer than three distinct salaries beat mine", which is the definition of being in the top three, and it is how the problem was solved before `DENSE_RANK` was widely available. It is worth reading once to see that `DENSE_RANK` is not magic: it is this count, computed efficiently. The `DISTINCT` inside is what makes it dense, and dropping it gives you `RANK`.

---

### What the database actually does

Sort by `(departmentId, salary DESC)`, then one pass assigning dense ranks, resetting the counter at each department boundary and incrementing it only when the salary changes. Then filter to rank 3 or less, then join to `Department` for the name.

The correlated version is $O(n^2)$ within each department: for each employee, scan the department again counting distinct higher salaries. A thousand employees in one department is around a million comparisons, against one sort of a thousand rows. This is the same gap as in [Last Person to Fit in the Bus](../5-advanced-select-and-joins/6-last-person-to-fit-in-the-bus.md), and the same signal: **a correlated subquery counting rows that compare against the current row is a window function written the slow way.**

An index on `(departmentId, salary)` supplies the sort order directly, so the window needs no sorting at all and the whole thing becomes a single ordered scan. That index is also what a real payroll system would have, for unrelated reasons, which is often how it goes: the index you need for ranking is usually already there for filtering.

One thing to watch when adapting this. `DENSE_RANK() OVER (PARTITION BY departmentId ORDER BY salary DESC)` with nulls in `salary` places them according to the engine's null ordering, which in MySQL puts them last under `DESC` and in PostgreSQL puts them first unless you write `NULLS LAST`. A null salary ranking first would push a real earner out of the top three.

---

### Remember this

`ROW_NUMBER` counts rows, `RANK` counts rows with gaps after ties, and `DENSE_RANK` counts distinct values. A question about the top n **values** wants `DENSE_RANK`, and it can return more than n rows. A correlated subquery that counts how many rows beat the current one is the slow spelling of exactly these functions.
