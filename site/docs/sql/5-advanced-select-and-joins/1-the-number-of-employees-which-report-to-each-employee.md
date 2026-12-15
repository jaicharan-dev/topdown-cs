---
id: 1-the-number-of-employees-which-report-to-each-employee
title: "1731. The Number of Employees Which Report to Each Employee"
description: "Counting and averaging over the same self join, and a rounding mode that is not what you expect"
sidebar_position: 1
sidebar_class_name: sidebar-easy
---

<span className="badge badge--success margin-bottom--md">Easy</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Advanced Select and Joins</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Self join</span>

**Background:** [SQL join types](../../dbms-essential/5-sql-join-types.md) · [employees earning more than their manager](../../dbms-additional/24-employees-earning-more-than-manager.md) · [WHERE vs HAVING](../../dbms-essential/4-where-vs-having.md)

> **Problem Statement:** `Employees` has `employee_id`, `name`, `reports_to` and `age`. For each employee with **at least one** person reporting to them, report `employee_id`, `name`, the number of reports, and the **average age of those reports rounded to the nearest integer**. Order by `employee_id`.

```text
Input:                                     Output:
+-------------+--------+------------+-----+ +------+-------+---------+---------+
| employee_id | name   | reports_to | age | | id   | name  | reports | avg_age |
+-------------+--------+------------+-----+ +------+-------+---------+---------+
| 9           | Hercy  | null       | 43  | | 1    | Mich. | 3       | 38      |
| 6           | Alice  | 9          | 41  | | 9    | Hercy | 1       | 41      |
| 4           | Bob    | 9          | 36  | +------+-------+---------+---------+
| 2           | Winston| null       | 37  |
+-------------+--------+------------+-----+
     (abridged; the full input also has Michael with three reports)
```

---

### Picture it

The adjacency list from [Managers with at Least 5 Direct Reports](../2-basic-joins/8-managers-with-at-least-5-direct-reports.md), asking for two numbers instead of one: how many report to each manager, and how old they are on average.

The structural part you have already done. What is new is that **both numbers come from the same side of the same join**, and that the rounding here has a wrinkle worth knowing about.

---

### How to think about it

Self join manager to report, group by the manager, and compute both aggregates at once:

```sql
FROM Employees m
JOIN Employees e ON e.reports_to = m.employee_id
GROUP BY m.employee_id, m.name
```

`COUNT(*)` and `AVG(e.age)` then both describe the reports, because the reports are the rows of the group. The manager's own row appears once per report, which is exactly what makes `m.name` safe to group by and `e.age` the right column to average. Getting the aliases the wrong way round averages the manager's age against itself, which produces a number rather than an error.

**"At least one report" needs no `HAVING`.** An inner join already drops a manager with no reports, because they match nothing. A `HAVING COUNT(*) >= 1` would be harmless and redundant. Contrast Managers with at Least 5 Direct Reports, where the threshold was 5 and `HAVING` was doing real work.

**The rounding is the interesting part.** The question says round to the nearest integer, and `ROUND(x, 0)` does that. But the mode matters at exactly `.5`:

- `ROUND` in MySQL on a `DECIMAL` rounds **half away from zero**, so `2.5` becomes `3`.
- `ROUND` in MySQL on a `DOUBLE` uses the C library, which rounds **half to even**, so `2.5` becomes `2` and `3.5` becomes `4`.
- PostgreSQL's `round(numeric)` rounds half away from zero; `round(double precision)` rounds half to even.

Half to even, also called banker's rounding, exists because always rounding `.5` up biases a long column of numbers upward. It is the IEEE 754 default and therefore what floating point does unless something intervenes.

`AVG` over integers returns a `DECIMAL` in MySQL, so the away-from-zero behaviour applies and `ROUND(AVG(age))` gives the expected answers here. The reason to know all this is that the same expression on a `DOUBLE` column would differ by one at exact halves, which is a difference that shows up in a test and nowhere in the code.

---

### Walking through the example

**Hercy**, id 9, has Alice (41) and Bob (36) pointing at him in the abridged table above. In the full input Hercy has one report, aged 41, so the output row is `9, Hercy, 1, 41`.

**Michael**, id 1, has three reports in the full input, whose ages average to 38.

Winston has `reports_to` of null and nobody reporting to him, so he appears in neither column of the output: not as a manager, because nobody points at him, and not as a report, because he points at nobody. An employee can be absent from a self join on both sides at once, which is worth seeing.

The averaging is over the **reports' ages**, never the manager's. Hercy is 43 and that number appears nowhere in the output.

---

### The query

```sql
SELECT m.employee_id,
       m.name,
       COUNT(*) AS reports_count,
       ROUND(AVG(e.age)) AS average_age
FROM Employees m
JOIN Employees e
  ON e.reports_to = m.employee_id
GROUP BY m.employee_id, m.name
ORDER BY m.employee_id;
```

---

### What the database actually does

One pass over the join, one hash entry per manager holding a count and a running sum for the average, then a sort for the `ORDER BY`.

Grouping by `m.employee_id, m.name` rather than by the name alone is the point from Managers with at Least 5 Direct Reports: two managers can share a name, and grouping by the label would merge them. Including the id makes the groups correct and lets the engine use the primary key.

Something worth noticing about the cost of a second aggregate: there is almost none. `COUNT` needs a counter and `AVG` needs a sum and a counter, so together they are three numbers per group instead of one. Adding `MIN(age)` and `MAX(age)` would add two more. **Aggregates over the same group are nearly free once you are already grouping**, which is why a reporting query computing eight numbers at once is normal and eight queries computing one each is not.

An index on `reports_to` turns the join into a seek per manager. Without one it is a hash join on a table scanned twice, which at this size is immaterial and on a large org chart is not.

---

### Remember this

Several aggregates over one group cost one pass, so compute them together rather than in separate queries. An inner join already enforces "has at least one", so no `HAVING` is needed for a threshold of one. `ROUND` at exactly `.5` depends on the type: decimals round half away from zero, doubles round half to even.
