---
id: 4-second-highest-salary
title: "176. Second Highest Salary"
description: "Second place when there may be no second place, and why LIMIT alone fails"
sidebar_position: 4
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">String Functions</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">NULL</span>

**Background:** [NULL and three-valued logic](../0-essentials/1-null-and-three-valued-logic.md) · [window functions](../0-essentials/2-window-functions.md) · [second highest salary without LIMIT](../../dbms-additional/22-second-highest-salary-without-limit.md)

> **Problem Statement:** `Employee` has `id` and `salary`. Report the **second highest distinct salary**. If there is no second highest, report `null`.

```text
Input:              Output:        Second case:   Output:
+----+--------+     +---------------------+  +----+--------+  +---------------------+
| id | salary |     | SecondHighestSalary |  | id | salary |  | SecondHighestSalary |
+----+--------+     +---------------------+  +----+--------+  +---------------------+
| 1  | 100    |     | 200                 |  | 1  | 100    |  | null                |
| 2  | 200    |     +---------------------+  +----+--------+  +---------------------+
| 3  | 300    |
+----+--------+
```

---

### Picture it

Salaries ranked highest first, and you want the one in second place. With a single employee there is no second place, and the answer must be a row containing `null` rather than no row at all.

That second requirement is the same as in [Biggest Single Number](../4-sorting-and-grouping/6-biggest-single-number.md), and it defeats the first thing everybody writes.

---

### How to think about it

The natural attempt:

```sql
SELECT DISTINCT salary FROM Employee ORDER BY salary DESC LIMIT 1 OFFSET 1;
```

`OFFSET 1` skips the highest and `LIMIT 1` takes the next. Correct for the first case, and for the second it returns **zero rows** where one row holding `null` is required.

Two ways to fix it, and both are worth knowing.

**Wrap it in a subquery.** As in Biggest Single Number, an aggregate with no `GROUP BY` always returns exactly one row:

```sql
SELECT (SELECT DISTINCT salary FROM Employee
        ORDER BY salary DESC LIMIT 1 OFFSET 1) AS SecondHighestSalary;
```

A **scalar subquery returning no rows evaluates to `NULL`**. That rule is doing the work here, and it is the counterpart to the aggregate rule: both are ways of guaranteeing one row out of something that might produce none.

**Or use `MAX` of everything below the maximum:**

```sql
SELECT MAX(salary) AS SecondHighestSalary
FROM Employee
WHERE salary < (SELECT MAX(salary) FROM Employee);
```

With one employee, the inner `MAX` is 100, nothing is below it, and `MAX` over an empty set is `NULL`. One row, containing null, with no special handling. This version is the clearer of the two, because the `null` arises from an understood rule rather than from a subquery happening to be empty.

**Distinct matters.** Two employees both on 300 mean the second highest **distinct** salary is 200, not 300. The `MAX` form handles this naturally, since `salary < 300` excludes both. The `OFFSET` form needs the explicit `DISTINCT`, or the second row is the duplicate 300.

**And the general form.** For the nth highest, `OFFSET n-1`, or:

```sql
SELECT DISTINCT salary FROM (
  SELECT salary, DENSE_RANK() OVER (ORDER BY salary DESC) AS rnk FROM Employee
) t WHERE rnk = 2;
```

`DENSE_RANK` rather than `RANK` or `ROW_NUMBER`, for the reason established in [Department Top Three Salaries](../6-subqueries/7-department-top-three-salaries.md): the question is about distinct **values**, and `DENSE_RANK` numbers distinct values. With salaries `300, 300, 200`, `ROW_NUMBER` makes the second 300 and `DENSE_RANK` makes it 200.

This version also returns no rows when there is no second salary, so it needs the same outer wrapping. That is worth noticing: **the window function is the most general tool and it does not solve the empty-result problem**, which is a separate concern about result shape rather than about ranking.

---

### Walking through the example

**First case: 100, 200, 300.** The maximum is 300. The largest salary below 300 is **200**.

**Second case: 100 only.** The maximum is 100. Nothing is below 100, so `MAX` over an empty set is `NULL`, and the output is one row holding null.

The second case is the entire point of the problem, and the `LIMIT`/`OFFSET` answer that looks right fails it by returning an empty result instead of a null one. "No rows" and "a row containing nothing" look similar in a console and are completely different to a program consuming the result.

---

### The query

```sql
SELECT MAX(salary) AS SecondHighestSalary
FROM Employee
WHERE salary < (SELECT MAX(salary) FROM Employee);
```

---

### What the database actually does

Two passes over `Employee`: one for the inner maximum, one for the filtered maximum. The inner subquery is uncorrelated, so it is evaluated once and treated as a constant, as in [Percentage of Users Attended a Contest](../3-aggregate-functions/4-percentage-of-users-attended-a-contest.md).

With an index on `salary`, both maxima are index reads rather than scans: the largest value is the last entry in the index, and the largest below a bound is a backward seek from that bound. So this is two index probes on a large table, which is as cheap as it gets.

The `LIMIT 1 OFFSET 1` version with an index is comparable: walk the index backwards, skip one distinct value, take the next. Without an index it is a full sort, which is worse than two scans once the table is large.

Worth noting what `NULL` means in the answer. It is reported for "there is no second salary", which is a genuine absence and the right use of null. If the table were empty, the query would also return null, now meaning "there are no salaries at all". Two different situations collapsing to the same output is a limitation of the required result shape rather than of the query, and it is the sort of ambiguity worth noticing when you design an API that returns null.

---

### Remember this

A scalar subquery returning no rows evaluates to `NULL`, and an aggregate with no `GROUP BY` always returns one row; both are ways to guarantee a row where `LIMIT` would give you none. For the nth highest **distinct** value, use `MAX` below a bound, `DISTINCT` with `OFFSET`, or `DENSE_RANK`, and remember the window version still returns no rows when the rank does not exist.
