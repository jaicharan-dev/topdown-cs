---
id: 4-article-views-i
title: "1148. Article Views I"
description: "A self comparison inside one row, and why DISTINCT is required rather than tidy"
sidebar_position: 4
sidebar_class_name: sidebar-easy
---

<span className="badge badge--success margin-bottom--md">Easy</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Select</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">DISTINCT</span>

**Background:** [query execution order](../../dbms-essential/6-sql-query-execution-order.md) · [primary, unique and foreign keys](../../dbms-essential/2-primary-unique-foreign-key.md)

> **Problem Statement:** Table `Views` records that a viewer looked at an article: `article_id`, `author_id`, `viewer_id`, `view_date`. The table has **no primary key** and may contain duplicate rows. Find all the authors who viewed at least one of their own articles, returning the id as `id`, sorted ascending.

```text
Input:                                              Output:
+------------+-----------+-----------+------------+ +------+
| article_id | author_id | viewer_id | view_date  | | id   |
+------------+-----------+-----------+------------+ +------+
| 1          | 3         | 5         | 2019-08-01 | | 4    |
| 1          | 3         | 6         | 2019-08-02 | | 7    |
| 2          | 7         | 7         | 2019-08-01 | +------+
| 2          | 7         | 6         | 2019-08-02 |
| 4          | 7         | 1         | 2019-07-22 |
| 3          | 4         | 4         | 2019-07-21 |
| 3          | 4         | 4         | 2019-07-21 |
+------------+-----------+-----------+------------+
```

---

### Picture it

A visitors' book where each line says who wrote the article and who came to read it. You want the lines where those two are the same person: the author checking their own work.

You are not comparing one row against another. **Everything you need is inside a single row**, which makes this far simpler than it first sounds and is the thing to notice early.

---

### How to think about it

Two columns can be compared to each other exactly as a column can be compared to a constant:

```sql
WHERE author_id = viewer_id
```

The rest of the problem is the two details the question plants deliberately.

**It says the table has no primary key and may contain duplicates.** Look at the last two rows: author 4 viewed article 3 on the same date, twice. Without `DISTINCT`, author 4 appears twice in the output. The question asks for the authors, and a person is one answer however many times they turn up, so `DISTINCT` is required for correctness rather than neatness.

**It says the column must be called `id`.** The source column is `author_id`, so it needs an alias. `AS` renames a column in the output and changes nothing about the table.

**It says sorted ascending.** As in the first problem of this section, no order is guaranteed without `ORDER BY`, so an ordering that is asked for has to be written.

---

### Walking through the example

| article | author | viewer | same? |
|---|---|---|---|
| 1 | 3 | 5 | no |
| 1 | 3 | 6 | no |
| 2 | 7 | **7** | **yes** |
| 2 | 7 | 6 | no |
| 4 | 7 | 1 | no |
| 3 | 4 | **4** | **yes** |
| 3 | 4 | **4** | **yes**, again |

Three rows match, giving `7, 4, 4`. `DISTINCT` collapses the pair of 4s, and `ORDER BY` puts them in order, for `4, 7`.

---

### The query

```sql
SELECT DISTINCT author_id AS id
FROM Views
WHERE author_id = viewer_id
ORDER BY id;
```

---

### What the database actually does

Scan, filter, deduplicate, sort.

The deduplication is the expensive step. To know whether it has seen a value before, the engine either builds a hash table of everything it has emitted or sorts the results and drops neighbouring repeats. Either way it costs memory proportional to the number of distinct values, and if that exceeds the memory it is allowed, it spills to disk and gets slower by a large factor.

There is a small saving available here. The engine has to sort for `ORDER BY` anyway, and once rows are sorted, duplicates are adjacent and removing them is one cheap pass. A good optimiser spots that the `DISTINCT` and the `ORDER BY` are on the same column and does one sort for both rather than a hash plus a sort.

One thing the ordering relies on: you can `ORDER BY` the **alias** `id` rather than repeating `author_id`. This works because `ORDER BY` is evaluated after the `SELECT` list, so by the time it runs, the output column exists and has that name. `WHERE` cannot do this, because it runs before the `SELECT` list and the alias does not exist yet. That evaluation order (`FROM`, `WHERE`, `GROUP BY`, `HAVING`, `SELECT`, `ORDER BY`) explains most of the "why can I use the alias here and not there" confusion in SQL, and it is worth learning once.

---

### Remember this

Two columns of the same row compare like any other pair of expressions, so a self comparison needs no join. When a question says the table has no primary key, it is telling you duplicates exist and `DISTINCT` is part of the answer. `ORDER BY` can use a `SELECT` alias because it runs last; `WHERE` cannot, because it runs first.
