---
id: 8-managers-with-at-least-5-direct-reports
title: "570. Managers with at Least 5 Direct Reports"
description: "A hierarchy stored in one table, and HAVING as the filter that runs after the counting"
sidebar_position: 8
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Basic Joins</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">HAVING</span>

**Background:** [WHERE vs HAVING](../../dbms-essential/4-where-vs-having.md) · [SQL join types](../../dbms-essential/5-sql-join-types.md) · [employees earning more than their manager](../../dbms-additional/24-employees-earning-more-than-manager.md)

> **Problem Statement:** `Employee` has `id`, `name`, `department` and `managerId`, where `managerId` is the id of another row in the same table and is `null` for someone with no manager. Find the managers with **at least five direct reports**. Return their `name`.

```text
Input:                                          Output:
+-----+-------+------------+-----------+        +------+
| id  | name  | department | managerId |        | name |
+-----+-------+------------+-----------+        +------+
| 101 | John  | A          | null      |        | John |
| 102 | Dan   | A          | 101       |        +------+
| 103 | James | A          | 101       |
| 104 | Amy   | A          | 101       |
| 105 | Anne  | A          | 101       |
| 106 | Ron   | B          | 101       |
+-----+-------+------------+-----------+
```

---

### Picture it

One staff list, where each person's row names their boss. The org chart is not a second table; it is a column pointing back into the same table. This is an **adjacency list**, and it is how hierarchies are normally stored: one pointer per row, the whole tree implied.

To count someone's reports you look for every row whose `managerId` is their `id`.

---

### How to think about it

Two readings of the problem, both correct, and the difference between them is worth more than the answer.

**Reading one: group the reports.** Every row carrying a `managerId` is one report for that manager. So group by `managerId` and count:

```sql
SELECT managerId FROM Employee GROUP BY managerId HAVING COUNT(*) >= 5
```

That gives the manager's **id**. The question wants the name, which lives on the manager's own row, so the result has to be joined back to `Employee` to fetch it. That is the self join, and here it is a lookup rather than a pairing.

**Reading two: join first, then count.** Put the table beside itself, manager on one side and report on the other, group by the manager, count:

```sql
FROM Employee m JOIN Employee e ON e.managerId = m.id
GROUP BY m.id, m.name HAVING COUNT(*) >= 5
```

Both are fine. The second reads more directly as the sentence "for each manager, count the employees reporting to them", so that is the one written out below.

The genuinely new idea is **`HAVING`**.

`WHERE` filters rows **before** they are grouped. At that point no counts exist yet, so `WHERE COUNT(*) >= 5` is an error rather than a slow way of getting the answer. `HAVING` filters groups **after** aggregation, when the counts do exist. The order is fixed and it explains itself once you have seen it written down:

```text
FROM      which tables
WHERE     which rows survive            <- no aggregates yet
GROUP BY  collapse rows into groups
HAVING    which groups survive          <- aggregates exist
SELECT    which columns, and aliases
ORDER BY  arrange the output            <- can use those aliases
```

The practical rule: **a condition on individual rows goes in `WHERE`, a condition on an aggregate goes in `HAVING`.** Putting a non-aggregate condition in `HAVING` usually still works and is slower, because the rows were carried through the grouping before being discarded.

"At least five" is `>= 5`, the same reading-the-wording point as [Big Countries](../1-select/3-big-countries.md).

---

### Walking through the example

Join each employee to their manager:

| employee | managerId | manager |
|---|---|---|
| John | null | matches nothing, dropped |
| Dan | 101 | John |
| James | 101 | John |
| Amy | 101 | John |
| Anne | 101 | John |
| Ron | 101 | John |

Grouping by manager gives one group, John, with five rows. `5 >= 5` holds, so John is the answer.

John's own row disappearing from the left side is the inner join doing the right thing: his `managerId` is null, and null matches nothing, so he contributes no report. He still appears in the output, because he is there as a **manager**, on the other side of the join. One row playing two roles in one query is the thing to get comfortable with here.

Ron is in department B while his manager is in department A. The question says nothing about departments, so this changes nothing, and it is in the data to catch anyone who assumed reports share their manager's department.

---

### The query

```sql
SELECT m.name
FROM Employee m
JOIN Employee e
  ON e.managerId = m.id
GROUP BY m.id, m.name
HAVING COUNT(*) >= 5;
```

Grouping by `m.id` as well as `m.name` matters: two different managers could share a name, and grouping by name alone would merge them and overcount. **Group by the key, not by the label**, and carry the label along because you want to display it.

---

### What the database actually does

Self join, group, filter the groups. With an index on `managerId` the join is a seek per manager; without one it is a hash join, building on the smaller side.

Worth knowing about the adjacency list more generally, since this is the first one you have met. It is excellent at exactly the question asked here, because direct reports are one hop away and one hop is one join. It is bad at questions spanning an unknown number of levels, such as "everyone under John, at any depth". That needs a **recursive CTE** (`WITH RECURSIVE`), which keeps joining the table to itself until no new rows appear. The alternatives, like storing a materialised path (`/101/102/`) or nested set bounds, make deep queries cheap and make moves and inserts expensive. Which one is right depends entirely on whether the tree is read more often than it is reshaped.

---

### Remember this

A hierarchy in one table is an adjacency list, and one join resolves one level of it. `WHERE` filters rows before grouping and `HAVING` filters groups after, so any condition on a `COUNT`, `SUM` or `AVG` belongs in `HAVING`. Group by the key and carry the label, because two rows can share a name.
