---
id: 4-classes-more-than-5-students
title: "596. Classes More Than 5 Students"
description: "The smallest possible GROUP BY and HAVING, and a title that disagrees with the question"
sidebar_position: 4
sidebar_class_name: sidebar-easy
---

<span className="badge badge--success margin-bottom--md">Easy</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Sorting and Grouping</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">HAVING</span>

**Background:** [WHERE vs HAVING](../../dbms-essential/4-where-vs-having.md) · [query execution order](../../dbms-essential/6-sql-query-execution-order.md)

> **Problem Statement:** `Courses` has `student` and `class`, keyed on both. Find all the classes that have **at least five students**.

```text
Input:                     Output:
+---------+----------+     +---------+
| student | class    |     | class   |
+---------+----------+     +---------+
| A       | Math     |     | Math    |
| B       | English  |     +---------+
| C       | Math     |
| D       | Biology  |
| E       | Math     |
| F       | Computer |
| G       | Math     |
| H       | Math     |
| I       | Math     |
+---------+----------+
```

---

### Picture it

A class register. Count the names against each class, keep the classes with at least five.

This is the plainest `GROUP BY` plus `HAVING` there is, which makes it the right place to be precise about two things: what the threshold actually is, and why `DISTINCT` is not needed here when it was needed two problems ago.

---

### How to think about it

**The threshold.** The title says "More Than 5" and the question says "at least five". They disagree, and the question is what the grader checks: `>= 5`. With Math having exactly five students, this is not academic. A `> 5` returns nothing at all, which is the kind of empty result that looks like a bug elsewhere.

The general habit: **read the question body, not the title**, and when a count has a boundary, check what the example does at exactly that boundary. This example was clearly built to catch `> 5`.

**Why no `DISTINCT`.** The key is `(student, class)`, so a student appears at most once per class. A plain `COUNT(*)` therefore counts students correctly. Had the table allowed a student to enrol twice, `COUNT(DISTINCT student)` would be needed, as in [Number of Unique Subjects Taught by Each Teacher](../4-sorting-and-grouping/1-number-of-unique-subjects-taught-by-each-teacher.md).

This is the second time the primary key has settled the question, and it is worth making the habit explicit: **before writing a count, read the key to find out whether the thing you are counting can repeat.** It takes a second and it is the difference between a correct query and a plausible one.

**`HAVING`, not `WHERE`.** The condition is on a count, which does not exist until after grouping, so it goes in `HAVING`. The clause order from [Managers with at Least 5 Direct Reports](../2-basic-joins/8-managers-with-at-least-5-direct-reports.md):

```text
FROM -> WHERE -> GROUP BY -> HAVING -> SELECT -> ORDER BY
```

---

### Walking through the example

| class | students | count | kept? |
|---|---|---|---|
| Math | A, C, E, G, H, I | **6** | **yes** |
| English | B | 1 | no |
| Biology | D | 1 | no |
| Computer | F | 1 | no |

Math has six, comfortably over the line either way. The threshold distinction bites on a dataset where a class has exactly five, which LeetCode's hidden tests include even though the visible example does not. Writing `>= 5` because the question says so, rather than because the example forced you to, is the point.

---

### The query

```sql
SELECT class
FROM Courses
GROUP BY class
HAVING COUNT(*) >= 5;
```

---

### What the database actually does

Group, count, filter the groups. A hash aggregate keyed on `class`, one counter per class, then a pass over the groups keeping those at five or more.

Two small things worth noticing about this minimal query.

**No `SELECT` of the count.** `HAVING` can reference an aggregate that does not appear in the `SELECT` list, because `HAVING` runs before `SELECT`. The count is computed, used for the filter, and discarded. People sometimes add the count to the output believing it is required; it is not.

**`HAVING` is not merely shorthand for a `WHERE` on a subquery result.** You can write:

```sql
SELECT class FROM (
  SELECT class, COUNT(*) AS n FROM Courses GROUP BY class
) t WHERE n >= 5;
```

and it produces the same plan in most engines, because the optimiser flattens the subquery back into a `HAVING`. It is more typing for the same thing. `HAVING` exists precisely so you do not need the subquery.

Where the subquery form does earn its place is when you need the aggregate in more than one condition, or when you need to compare two aggregates to each other in a way `HAVING` would make unreadable. For a single threshold, `HAVING` is the answer.

---

### Remember this

Read the question body rather than the title, and check the boundary: "at least five" is `>= 5`, and this problem's own title says otherwise. Read the primary key before counting, to learn whether the thing being counted can repeat and therefore whether `DISTINCT` is needed. A condition on an aggregate goes in `HAVING`, which runs before `SELECT` and so can use an aggregate the output never shows.
