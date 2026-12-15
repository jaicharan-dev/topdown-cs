---
id: 1-number-of-unique-subjects-taught-by-each-teacher
title: "2356. Number of Unique Subjects Taught by Each Teacher"
description: "COUNT DISTINCT, and the composite key that explains why the duplicates are there"
sidebar_position: 1
sidebar_class_name: sidebar-easy
---

<span className="badge badge--success margin-bottom--md">Easy</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Sorting and Grouping</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">COUNT DISTINCT</span>

**Background:** [WHERE vs HAVING](../../dbms-essential/4-where-vs-having.md) · [primary, unique and foreign keys](../../dbms-essential/2-primary-unique-foreign-key.md)

> **Problem Statement:** `Teacher` has `teacher_id`, `subject_id` and `dept_id`, with all three forming the primary key. Calculate the **number of unique subjects** each teacher teaches.

```text
Input:                                 Output:
+------------+------------+---------+  +------------+-----+
| teacher_id | subject_id | dept_id |  | teacher_id | cnt |
+------------+------------+---------+  +------------+-----+
| 1          | 2          | 3       |  | 1          | 2   |
| 1          | 2          | 4       |  | 2          | 4   |
| 1          | 3          | 3       |  +------------+-----+
| 2          | 1          | 1       |
| 2          | 2          | 1       |
| 2          | 3          | 1       |
| 2          | 4          | 1       |
+------------+------------+---------+
```

---

### Picture it

A timetable where a teacher teaches a subject **within a department**, so the same subject taught in two departments is two rows. You are asked how many subjects a teacher teaches, and a subject taught twice is still one subject.

The whole problem is in the primary key, and reading it is the skill being tested.

---

### How to think about it

`(teacher_id, subject_id, dept_id)` being the key means **a row is unique on all three together**, so any two of them can repeat. Teacher 1 has subject 2 twice, once for department 3 and once for department 4, and that is valid data rather than a duplicate to be cleaned up.

So `COUNT(*)` would give teacher 1 three rows and the answer 3. The question wants 2.

```sql
COUNT(DISTINCT subject_id)
```

`DISTINCT` inside the count removes the repeats before counting. This completes the small family worth knowing by heart:

| | counts |
|---|---|
| `COUNT(*)` | rows, nulls included |
| `COUNT(col)` | non-null values in `col` |
| `COUNT(DISTINCT col)` | distinct non-null values in `col` |

All three give different answers here if a subject repeats or a column is nullable, and choosing between them is the single most common decision in aggregate SQL. Note the third skips nulls too, so a teacher whose only subject was null would count 0 rather than 1.

The grouping is by teacher, and nothing else. Grouping by `(teacher_id, dept_id)`, which the schema might tempt you towards, answers a different question: how many subjects a teacher teaches **in each department**. Group by exactly what the question says the answer has one row per.

---

### Walking through the example

**Teacher 1** has three rows, with subjects 2, 2 and 3. Distinct subjects: `{2, 3}`, so **2**.

**Teacher 2** has four rows, with subjects 1, 2, 3 and 4, all in department 1. Distinct subjects: `{1, 2, 3, 4}`, so **4**.

The two teachers are a matched pair of test cases. Teacher 1 teaches in two departments and repeats a subject, so `COUNT(*)` and `COUNT(DISTINCT subject_id)` disagree. Teacher 2 stays in one department and repeats nothing, so they agree. A query using plain `COUNT(*)` gets teacher 2 right and teacher 1 wrong, which is exactly how a half-correct answer presents itself.

---

### The query

```sql
SELECT teacher_id,
       COUNT(DISTINCT subject_id) AS cnt
FROM Teacher
GROUP BY teacher_id;
```

---

### What the database actually does

Group by teacher, and within each group collect the distinct subjects.

This is where `COUNT(DISTINCT)` differs from its plain siblings in a way worth knowing. `COUNT(*)`, `SUM` and `AVG` keep a single running number per group, so their memory depends only on how many groups there are. `COUNT(DISTINCT x)` has to **remember every distinct value it has seen** in order to know whether the next one is new, so its memory grows with the data inside each group.

For a few subjects per teacher that is nothing. For `COUNT(DISTINCT user_id)` over a billion-row table it is the reason the query runs out of memory or spills to disk, and it is why large-scale systems reach for approximate counters such as HyperLogLog, which estimate a distinct count in fixed memory by accepting roughly a 2% error. If you ever see `APPROX_COUNT_DISTINCT`, that is what it is for.

The engine has two ways to do it:

- **Hash.** A set per group, adding each value. One pass.
- **Sort.** Sort by `(teacher_id, subject_id)`, then walk, counting a value only when it differs from the previous one. No set to hold, and free if an index already provides that order.

Here `(teacher_id, subject_id, dept_id)` is the primary key, so an index on exactly that order exists. The engine can walk it, and both the grouping and the distinctness fall out of the ordering with nothing to build in memory. **A composite primary key is also an index on its columns left to right**, which is why key order is a design decision rather than a formality.

---

### Remember this

`COUNT(*)` counts rows, `COUNT(col)` counts non-null values, and `COUNT(DISTINCT col)` counts distinct ones. Read the primary key to learn which columns may repeat: here it names three, so any two of them can, and that is what makes `DISTINCT` necessary. `COUNT(DISTINCT)` is the expensive member of the family, because it has to remember what it has already seen.
