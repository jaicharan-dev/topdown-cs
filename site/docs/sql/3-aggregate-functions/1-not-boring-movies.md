---
id: 1-not-boring-movies
title: "620. Not Boring Movies"
description: "The modulo test for odd numbers, and a sort direction that has to be asked for"
sidebar_position: 1
sidebar_class_name: sidebar-easy
---

<span className="badge badge--success margin-bottom--md">Easy</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Aggregate Functions</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">ORDER BY</span>

**Background:** [query execution order](../../dbms-essential/6-sql-query-execution-order.md)

> **Problem Statement:** `Cinema` has `id`, `movie`, `description` and `rating`. Report the movies with an **odd-numbered id** and a description that is **not** `'boring'`. Order the result by `rating` **descending**.

```text
Input:                                           Output:
+----+------------+-------------+--------+       +----+-----------+-----------+--------+
| id | movie      | description | rating |       | id | movie     | descrip.  | rating |
+----+------------+-------------+--------+       +----+-----------+-----------+--------+
| 1  | War        | great 3D    | 8.9    |       | 5  | House     | great 3D  | 9.1    |
| 2  | Science    | fiction     | 8.5    |       | 1  | War       | great 3D  | 8.9    |
| 3  | irish      | boring      | 6.2    |       +----+-----------+-----------+--------+
| 4  | Ice song   | Fantacy     | 8.6    |
| 5  | House card | great 3D    | 9.1    |
+----+------------+-------------+--------+
```

---

### Picture it

A listings page with two rules: only the odd slots, and nothing anyone called boring. Then best first.

Despite sitting in the aggregate functions section, this problem has no aggregate in it. It is here as a warm-up, and the two things in it that are genuinely worth learning are the odd test and the sort direction.

---

### How to think about it

**Odd ids.** There is no `IS ODD`. The test is the remainder after dividing by two:

```sql
WHERE id % 2 = 1
```

`%` is the modulo operator, giving the remainder. An odd number leaves 1, an even number leaves 0. MySQL also spells it `MOD(id, 2) = 1`, which is the standard form and works in more engines.

One caution for when you leave this problem behind: for **negative** numbers, `-3 % 2` is `-1` in MySQL, PostgreSQL and SQL Server, not `1`. So `% 2 = 1` misses negative odd numbers, and the robust test is `% 2 != 0`. Ids are positive here, so either works, but the habit of writing `!= 0` costs nothing and is right everywhere.

**Not boring.** `description != 'boring'`. The `NULL` question from [Find Customer Referee](../1-select/2-find-customer-referee.md) applies in principle: if a description could be null, this would drop it. The schema here does not allow nulls in `description`, so a plain `!=` is correct. The point is that you **checked**, rather than that you added `OR IS NULL` reflexively.

Watch the case as well. `!=` on strings in MySQL is case-insensitive by default, because the usual collation is `utf8mb4_0900_ai_ci`, where `ci` means case-insensitive. So `'Boring'` would also be excluded. In PostgreSQL, which is case-sensitive, it would not be. This is a real portability difference and worth knowing before it surprises you.

**Descending order.** `ORDER BY rating DESC`. Ascending is the default, so `ASC` is optional and `DESC` is not. A question asking for highest first, most recent first, or best first is asking for `DESC`.

---

### Walking through the example

| id | odd? | description | not boring? | kept |
|---|---|---|---|---|
| 1 | yes | great 3D | yes | **yes**, 8.9 |
| 2 | no | fiction | yes | no |
| 3 | yes | boring | **no** | no |
| 4 | no | Fantacy | yes | no |
| 5 | yes | great 3D | yes | **yes**, 9.1 |

Two rows, sorted by rating descending: 9.1 then 8.9, so House card then War.

Each of the three excluded rows fails for a different reason, which is a sign of a well-built example: row 2 and 4 fail the odd test, row 3 passes it and fails on the description.

---

### The query

```sql
SELECT id, movie, description, rating
FROM Cinema
WHERE id % 2 != 0
  AND description != 'boring'
ORDER BY rating DESC;
```

---

### What the database actually does

Scan, filter, sort.

Neither condition can use an index. `id % 2` wraps the column in arithmetic, which is the non-sargability rule from [Invalid Tweets](../1-select/5-invalid-tweets.md), and `!=` is unindexable in general because it matches nearly everything: an index helps you find a value, not avoid one.

The sort is the part with a real cost. Sorting is $O(n \log n)$ on the rows that survived the filter, and if they do not fit in the memory the engine is allowed, it spills to disk and slows down sharply. Two things follow:

- **Filter before you sort**, which SQL already does for you: `WHERE` runs before `ORDER BY`, so only surviving rows are sorted. This is why the clause order in the language is not arbitrary.
- An index on `rating` could supply the rows already in order, letting the engine skip the sort. It would only choose that if reading the table in index order were cheaper than scanning and sorting, which for a small table it is not.

The other thing worth stating once: **a sort is the only way to guarantee order.** Without `ORDER BY`, a result's order is whatever the plan happened to produce. Change the plan, add an index, grow the table past a threshold, and the order changes with no warning and no error. This came up in [Recyclable and Low Fat Products](../1-select/1-recyclable-and-low-fat-products.md) and it is worth repeating, because the bug it causes appears months after the query was written.

---

### Remember this

Odd and even are modulo tests, and `% 2 != 0` is the form that also handles negatives. `ORDER BY` is ascending unless you write `DESC`. Case sensitivity in string comparison depends on the collation, so MySQL excludes `'Boring'` here and PostgreSQL would not.
