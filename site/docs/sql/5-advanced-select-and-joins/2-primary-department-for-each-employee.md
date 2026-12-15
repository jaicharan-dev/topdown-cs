---
id: 2-primary-department-for-each-employee
title: "1789. Primary Department for Each Employee"
description: "Two disjoint cases combined with UNION, and when a window function replaces it"
sidebar_position: 2
sidebar_class_name: sidebar-easy
---

<span className="badge badge--success margin-bottom--md">Easy</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Advanced Select and Joins</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">UNION</span>

**Background:** [UNION, INTERSECT and EXCEPT](../0-essentials/4-set-operators.md) · [window functions](../0-essentials/2-window-functions.md) · [ROW_NUMBER vs RANK vs DENSE_RANK](../../dbms-additional/23-rank-vs-dense-rank-vs-row-number.md)

> **Problem Statement:** `Employee` has `employee_id`, `department_id` and `primary_flag`, keyed on the first two. An employee can belong to several departments. If an employee belongs to **only one** department, `primary_flag` is `'N'` for that row and it is still their primary department. Report each employee's primary department.

```text
Input:                                      Output:
+-------------+---------------+--------------+ +-------------+---------------+
| employee_id | department_id | primary_flag | | employee_id | department_id |
+-------------+---------------+--------------+ +-------------+---------------+
| 1           | 1             | N            | | 1           | 1             |
| 2           | 1             | Y            | | 2           | 1             |
| 2           | 2             | N            | | 3           | 3             |
| 3           | 3             | N            | | 4           | 3             |
| 4           | 2             | N            | +-------------+---------------+
| 4           | 3             | Y            |
+-------------+---------------+--------------+
```

---

### Picture it

A staff directory where somebody can sit in several departments, one of them flagged as their main one. Except for the people in exactly one department, who have no flag set, because with only one department there was nothing to choose between.

So there are **two kinds of employee** and they are identified differently. That is the shape of the problem, and recognising it is the work.

---

### How to think about it

The two cases are **disjoint**, meaning no employee is in both, and the definition is worth being precise about:

- **In several departments.** Exactly one row has `primary_flag = 'Y'`, and that row is the answer.
- **In exactly one department.** The single row has `primary_flag = 'N'`, and that row is the answer.

So a flat `WHERE primary_flag = 'Y'` returns only the first kind and silently loses employees 1 and 3. A `WHERE` on the flag alone cannot work, because the flag's meaning depends on how many rows the employee has.

**The `UNION` solution** answers each case separately and stacks the results:

```sql
SELECT employee_id, department_id FROM Employee WHERE primary_flag = 'Y'
UNION
SELECT employee_id, department_id FROM Employee
GROUP BY employee_id HAVING COUNT(*) = 1
```

The second branch finds employees with a single row. (In MySQL, selecting `department_id` while grouping by `employee_id` works because the group has exactly one row; a strict engine wants `MIN(department_id)` or the group key extended.)

The distinction worth carrying away is between the two set operators:

- **`UNION`** removes duplicate rows, which costs a sort or a hash.
- **`UNION ALL`** keeps everything and is cheaper.

Here the branches are disjoint by construction, so no duplicates can arise, and `UNION ALL` is both correct and faster. **Use `UNION ALL` unless you actually need the deduplication**, because `UNION` pays for a deduplication pass whether or not there was anything to remove. Reaching for `UNION` by default is one of the more common quiet performance mistakes.

**The window function solution** handles both cases in one expression:

```sql
SELECT employee_id, department_id FROM (
  SELECT *, COUNT(*) OVER (PARTITION BY employee_id) AS dept_count
  FROM Employee
) t
WHERE primary_flag = 'Y' OR dept_count = 1;
```

`COUNT(*) OVER (PARTITION BY employee_id)` attaches each employee's department count to every one of their rows without collapsing them, which is exactly what is needed: the decision about a row depends on **how many siblings it has**, and a window function is how a row learns about its group while staying a row. This is the same tool as in [Biggest Single Number](../4-sorting-and-grouping/6-biggest-single-number.md), used for its real purpose.

---

### Walking through the example

| employee | rows | flags | primary |
|---|---|---|---|
| 1 | 1 | N | dept 1, **the only one** |
| 2 | 2 | Y on dept 1, N on dept 2 | dept 1, **flagged** |
| 3 | 1 | N | dept 3, **the only one** |
| 4 | 2 | N on dept 2, Y on dept 3 | dept 3, **flagged** |

Four employees, four rows out, two reaching the answer by each route. Employees 1 and 3 have `primary_flag = 'N'` and are still in the output, which is what the problem is built around and the thing a naive query gets wrong.

Every employee produces exactly one row, which is the sanity check: if your result has five rows, a branch is matching something twice.

---

### The query

```sql
SELECT employee_id, department_id
FROM Employee
WHERE primary_flag = 'Y'

UNION ALL

SELECT employee_id, department_id
FROM Employee
GROUP BY employee_id
HAVING COUNT(*) = 1;
```

---

### What the database actually does

Two separate scans of `Employee`, one filtered and one grouped, with the results concatenated. With `UNION ALL` the concatenation is free; with `UNION` the engine must additionally sort or hash the combined result to drop duplicates.

The window version reads the table **once**, sorting or hashing by `employee_id` to establish the partitions, then evaluating the filter per row. One pass against two is the main argument for it, and the secondary argument is that the rule lives in one place: the `UNION` version states the employee's identity twice, and a change to one branch that is not mirrored in the other produces a subtly wrong result.

A note on `UNION` and column names: the output column names come from the **first** branch, and the branches must agree on column count and compatible types. They do not have to agree on names, which means a mismatched second branch can line up the wrong columns without error if the types happen to be compatible. Two integer columns swapped between branches is a real bug that no engine will catch for you.

---

### Remember this

When a question has two disjoint cases identified by different rules, answering each and combining them with `UNION ALL` is a legitimate shape, not a failure to find the clever query. Use `UNION ALL` unless you need duplicates removed, because `UNION` pays for a deduplication pass regardless. When a row's fate depends on how many siblings it has, a window function lets it find out without collapsing the group.
