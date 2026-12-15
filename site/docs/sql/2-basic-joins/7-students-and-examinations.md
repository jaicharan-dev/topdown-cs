---
id: 7-students-and-examinations
title: "1280. Students and Examinations"
description: "Building the rows that should exist with a CROSS JOIN, then attaching the ones that do"
sidebar_position: 7
sidebar_class_name: sidebar-easy
---

<span className="badge badge--success margin-bottom--md">Easy</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Basic Joins</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">CROSS JOIN</span>

**Background:** [NULL and three-valued logic](../0-essentials/1-null-and-three-valued-logic.md) · [SQL join types](../../dbms-essential/5-sql-join-types.md)

> **Problem Statement:** `Students` has `student_id` and `student_name`. `Subjects` has `subject_name`. `Examinations` has `student_id` and `subject_name`, one row per sitting, with duplicates. Find **how many times each student attended each exam**, including the combinations with zero attendances. Order by `student_id`, then `subject_name`.

```text
Students          Subjects        Examinations            Output (partial)
+----+--------+   +-------------+ +------+------------+   +----+-------+---------+----------+
| id | name   |   | subject     | | id   | subject    |   | id | name  | subject | attended |
+----+--------+   +-------------+ +------+------------+   +----+-------+---------+----------+
| 1  | Alice  |   | Math        | | 1    | Math       |   | 1  | Alice | Math    | 3        |
| 2  | Bob    |   | Physics     | | 1    | Physics    |   | 1  | Alice | Physics | 2        |
| 13 | John   |   | Programming | | 1    | Programming|   | 1  | Alice | Program | 1        |
| 6  | Alex   |   +-------------+ | 2    | Programming|   | 2  | Bob   | Math    | 0        |
+----+--------+                   | 1    | Physics    |   | 2  | Bob   | Physics | 0        |
                                  | 1    | Math       |   | 2  | Bob   | Program | 1        |
                                  | 13   | Math       |   | 6  | Alex  | Math    | 0        |
                                  | 13   | Programming|   | ...                             |
                                  | 13   | Physics    |   +----+-------+---------+----------+
                                  | 2    | Math       |
                                  | 1    | Math       |
                                  +------+------------+
```

---

### Picture it

A register with a row for **every student and every subject**, whether or not they ever turned up. Four students and three subjects make twelve rows, and twelve rows must come out no matter what the attendance records say.

That is the thing to see first. The output is not built from the exam records. It is built from the **grid**, and the records are then counted into it. Getting this the right way round is the whole problem, because a query that starts from `Examinations` can never produce a zero: a student who never sat an exam has no row to count.

---

### How to think about it

**Step one: build the grid.** A `CROSS JOIN` pairs every row of one table with every row of another, producing all combinations:

```sql
FROM Students s
CROSS JOIN Subjects sub
```

Four students times three subjects is twelve rows. A cross join is usually a bug, the accidental result of forgetting a join condition, and this is one of the few times it is exactly what you want. It is worth noticing how it differs from the joins so far: there is no `ON`, because nothing is being matched.

**Step two: attach the records.** Every grid row must survive whether or not anybody sat that exam, so this is a `LEFT JOIN`, matched on both columns:

```sql
LEFT JOIN Examinations e
  ON e.student_id = s.student_id
 AND e.subject_name = sub.subject_name
```

**Step three: count.** Group by the grid cell and count the matched rows, and this is where the counting function matters:

- `COUNT(*)` counts **rows**, including the all-null row a `LEFT JOIN` makes for a non-match. Bob and Math would come out as **1**.
- `COUNT(e.student_id)` counts **non-null values** in that column. For Bob and Math there are none, so it is **0**.

So `COUNT(*)` gives the wrong answer here, and it gives it quietly. This is the single most useful distinction in the whole counting family: **`COUNT(*)` counts rows, `COUNT(column)` counts non-null values in that column**, and after an outer join those are different numbers. Count a column that comes from the right table.

---

### Walking through the example

Twelve grid cells, each counting its matches in `Examinations`:

| student | Math | Physics | Programming |
|---|---|---|---|
| 1 Alice | 3 | 2 | 1 |
| 2 Bob | 0 | 0 | 1 |
| 6 Alex | 0 | 0 | 0 |
| 13 John | 1 | 1 | 1 |

Alice sat Math three times, and the duplicate rows in `Examinations` are the point rather than dirty data: the question asks how many times, so each sitting is counted.

Alex is the row that proves the design. He appears nowhere in `Examinations`, and he still contributes three rows of zeros, because those rows came from the grid and not from the records.

---

### The query

```sql
SELECT s.student_id,
       s.student_name,
       sub.subject_name,
       COUNT(e.student_id) AS attended_exams
FROM Students s
CROSS JOIN Subjects sub
LEFT JOIN Examinations e
  ON e.student_id = s.student_id
 AND e.subject_name = sub.subject_name
GROUP BY s.student_id, s.student_name, sub.subject_name
ORDER BY s.student_id, sub.subject_name;
```

`student_name` is in the `GROUP BY` because it is in the `SELECT` and is not aggregated. Strict engines reject a query that selects a column it did not group by, since in general there could be many values per group. MySQL with `ONLY_FULL_GROUP_BY` turned off will allow it and pick one arbitrarily, which works until a group genuinely has two values and then returns a plausible wrong answer. Group by everything you select and do not aggregate.

---

### What the database actually does

The cross join is a pure multiplication: 4 times 3 memory rows, no condition to evaluate. Then the outer join and the grouping.

The thing to respect about `CROSS JOIN` is how fast the multiplication runs away. Four and three is twelve. A thousand students and fifty subjects is fifty thousand, still trivial. A million customers crossed with a million products is **a trillion rows**, which is not a slow query but a query that never finishes. Use it when one or both sides are a small, bounded set, as a subject list is, and never on two large tables.

The accidental version is worth being able to spot. In the older comma syntax, `FROM A, B` with the join condition missing from `WHERE` is a cross join, and it does not look like a mistake:

```sql
SELECT * FROM Students, Subjects          -- a cross join, written by accident
```

This is the practical argument for always using explicit `JOIN ... ON`: a missing condition is then a syntax error rather than a result with a million times too many rows.

---

### Remember this

When the answer must include combinations that have no data, build the complete grid with a `CROSS JOIN` and `LEFT JOIN` the data onto it. Counting cannot invent a zero for a row that does not exist, so the row has to be created first. `COUNT(*)` counts rows and `COUNT(column)` counts non-null values, and after an outer join only the second one gives you zero.
