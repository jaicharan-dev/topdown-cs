---
id: 5-group-sold-products-by-the-date
title: "1484. Group Sold Products By The Date"
description: "GROUP_CONCAT, the aggregate that returns a string, and the limit it silently hits"
sidebar_position: 5
sidebar_class_name: sidebar-easy
---

<span className="badge badge--success margin-bottom--md">Easy</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">String Functions</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">GROUP_CONCAT</span>

**Background:** [dates and times](../0-essentials/5-dates-and-times.md) · [WHERE vs HAVING](../../dbms-essential/4-where-vs-having.md)

> **Problem Statement:** `Activities` has `sell_date` and `product`, with duplicates. For each date, report the **number of different products** sold and **their names as a comma-separated list, sorted lexicographically**. Order by `sell_date`.

```text
Input:                        Output:
+------------+------------+   +------------+----------+------------------------------+
| sell_date  | product    |   | sell_date  | num_sold | products                     |
+------------+------------+   +------------+----------+------------------------------+
| 2020-05-30 | Headphone  |   | 2020-05-30 | 3        | Basketball,Headphone,T-Shirt |
| 2020-06-01 | Pencil     |   | 2020-06-01 | 2        | Bible,Pencil                 |
| 2020-06-02 | Mask       |   | 2020-06-02 | 1        | Mask                         |
| 2020-05-30 | Basketball |   +------------+----------+------------------------------+
| 2020-06-01 | Bible      |
| 2020-06-02 | Mask       |
| 2020-05-30 | T-Shirt    |
+------------+------------+
```

---

### Picture it

A sales log, several rows per day. For each day you want a count and a readable list of what sold.

Every aggregate so far has returned a number. This one returns **text**, assembled from the rows in the group, which is a different thing and the reason the problem exists.

---

### How to think about it

Two aggregates over a group by date:

```sql
COUNT(DISTINCT product) AS num_sold
GROUP_CONCAT(DISTINCT product ORDER BY product SEPARATOR ',') AS products
```

`GROUP_CONCAT` collapses a group's values into one string. Three parts of it matter here, and each corresponds to a requirement in the question:

- **`DISTINCT`** removes repeats. `Mask` sells twice on 2020-06-02 and must appear once. Same decision as `COUNT(DISTINCT ...)`, and the two must agree: a count of distinct products beside a list containing duplicates would be a visibly inconsistent row.
- **`ORDER BY product`** sorts **within** the string. This is a sort inside an aggregate, which is unusual and specific to `GROUP_CONCAT`. The question asks for lexicographical order, and without it the order is whatever the engine produced.
- **`SEPARATOR ','`** is the glue. A comma is the default in MySQL so it can be omitted, but writing it costs nothing and removes a thing to remember.

Note `ORDER BY product` inside the function is unrelated to the statement's own `ORDER BY sell_date`, which arranges the output rows. Two different sorts at two different levels, and both are required.

**Portability**, because this function is named differently everywhere:

| | |
|---|---|
| MySQL | `GROUP_CONCAT(x ORDER BY x SEPARATOR ',')` |
| PostgreSQL | `STRING_AGG(x, ',' ORDER BY x)` |
| SQL Server | `STRING_AGG(x, ',') WITHIN GROUP (ORDER BY x)` |
| SQLite | `GROUP_CONCAT(x, ',')`, with no ordering support |

Same idea, four spellings, and SQLite cannot sort within the group at all. This is the string-function portability point from [Fix Names in a Table](../7-string-functions/1-fix-names-in-a-table.md), at its worst.

---

### Walking through the example

| date | products in the log | distinct | sorted list |
|---|---|---|---|
| 2020-05-30 | Headphone, Basketball, T-Shirt | 3 | `Basketball,Headphone,T-Shirt` |
| 2020-06-01 | Pencil, Bible | 2 | `Bible,Pencil` |
| 2020-06-02 | Mask, Mask | **1** | `Mask` |

Each date tests something different. 2020-05-30 arrives out of order in the log and must come out sorted. 2020-06-01 would come out as `Pencil,Bible` without the inner `ORDER BY`, since that is log order. 2020-06-02 has the duplicate, and without `DISTINCT` it reads `2` and `Mask,Mask`, which is wrong twice over from one omission.

---

### The query

```sql
SELECT sell_date,
       COUNT(DISTINCT product) AS num_sold,
       GROUP_CONCAT(DISTINCT product ORDER BY product SEPARATOR ',') AS products
FROM Activities
GROUP BY sell_date
ORDER BY sell_date;
```

---

### What the database actually does

Group by date, and per group build both a distinct set for the count and a sorted, deduplicated string for the list. Then sort the output by date.

**The thing to know about `GROUP_CONCAT` is that it truncates.** MySQL caps the result at `group_concat_max_len` bytes, which defaults to **1024**. Past that the string is cut off, and by default this is a **warning rather than an error**, so the query succeeds and returns a silently incomplete value. A list of a few hundred product names will hit it.

```sql
SET SESSION group_concat_max_len = 1000000;
```

raises it. That this is a session variable with a small default is a strong hint about what the function is for: assembling a short label for display, not moving a dataset around as text.

Which leads to the design point. A comma-separated list is fine as **output**, for a report or a UI cell. It is the wrong thing to **store**, for every reason set out in [Patients With a Condition](../7-string-functions/2-patients-with-a-condition.md): you cannot index it, you cannot join on it, you cannot constrain it, and getting the elements back out means string splitting. `GROUP_CONCAT` builds the thing that problem had to pick apart. Build it at the edge, where the data is being displayed, and keep it out of your tables.

On cost: the aggregate holds the whole string per group in memory while building it, so unlike `SUM` or `COUNT`, its memory grows with the data in each group. Combined with the `DISTINCT` set, a group with many distinct values is doing real work.

---

### Remember this

`GROUP_CONCAT` (or `STRING_AGG`) is the aggregate that returns text, and it takes its own `DISTINCT` and `ORDER BY` inside the parentheses, separate from the statement's. It truncates at `group_concat_max_len`, 1024 bytes by default, with a warning rather than an error. Assembling a delimited list for display is fine; storing one is the problem from the previous page.
