---
id: 2-exchange-seats
title: "626. Exchange Seats"
description: "Computing a new id with arithmetic, and the odd one out at the end"
sidebar_position: 2
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Subqueries</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">CASE</span>

**Background:** [window functions](../0-essentials/2-window-functions.md) · [ROW_NUMBER vs RANK vs DENSE_RANK](../../dbms-additional/23-rank-vs-dense-rank-vs-row-number.md) · [views vs materialized views](../../dbms-additional/27-views-vs-materialized-views.md)

> **Problem Statement:** `Seat` has `id`, a continuous increment, and `student`. **Swap the seats of every two consecutive students.** If the number of students is odd, the last one keeps their seat. Return the result ordered by `id`.

```text
Input:              Output:
+----+---------+    +----+---------+
| id | student |    | id | student |
+----+---------+    +----+---------+
| 1  | Abbot   |    | 1  | Doris   |
| 2  | Doris   |    | 2  | Abbot   |
| 3  | Emerson |    | 3  | Green   |
| 4  | Green   |    | 4  | Emerson |
| 5  | Jeames  |    | 5  | Jeames  |
+----+---------+    +----+---------+
```

---

### Picture it

A row of desks, students swapping with their neighbour in pairs: 1 with 2, 3 with 4, and so on. Five students means the fifth has nobody to swap with and stays put.

The move that makes this easy is realising you are **not moving students**. You are computing, for each row, which seat its student ends up in. Then sorting by that number produces the swap. A query cannot reorder rows by rearranging them; it can only compute values and sort.

---

### How to think about it

Look at what happens to each id:

```text
1 -> 2      odd,  so +1
2 -> 1      even, so -1
3 -> 4      odd,  so +1
4 -> 3      even, so -1
5 -> 5      odd and last, so unchanged
```

The rule is almost entirely parity: **odd ids gain one, even ids lose one.** The only exception is an odd id that is also the last one, which has no partner.

So the new id is a three-branch `CASE`, using the `CASE` expression from [Triangle Judgement](../5-advanced-select-and-joins/3-triangle-judgement.md):

```sql
CASE WHEN id % 2 = 1 AND id = (SELECT MAX(id) FROM Seat) THEN id
     WHEN id % 2 = 1 THEN id + 1
     ELSE id - 1
END
```

**Branch order matters here**, and it is the first time it has. The last-student case is also an odd case, so if the plain odd branch came first it would match and add one, producing an id of 6 for a five-seat classroom. `CASE` stops at the first match, so the more specific condition has to be written first. Reordering those two lines is a correct-looking edit that breaks the query.

The `(SELECT MAX(id) FROM Seat)` is an uncorrelated scalar subquery, computed once, exactly as in [Percentage of Users Attended a Contest](../3-aggregate-functions/4-percentage-of-users-attended-a-contest.md). Note it is `MAX(id)` rather than `COUNT(*)`: the problem says the ids are a continuous increment so they agree, but the question being asked is "is this the last seat", which is about the largest id.

Then `ORDER BY` the computed id. Without it the rows come back in whatever order the scan produced, which here would be the original order with relabelled ids, and the output would look almost right. Same point as [Not Boring Movies](../3-aggregate-functions/1-not-boring-movies.md), costing correctness rather than tidiness.

A neater arithmetic form exists, worth seeing because it is how this is usually written:

```sql
id + CASE WHEN id % 2 = 1 THEN 1 ELSE -1 END
```

combined with the last-seat guard. And there is a window-function version avoiding the subquery entirely:

```sql
SELECT id,
       CASE WHEN id % 2 = 1 THEN LEAD(student) OVER (ORDER BY id)
            ELSE LAG(student) OVER (ORDER BY id) END AS student
FROM Seat;
```

Here an odd row takes the **next** student and an even row takes the **previous** one. The last row's `LEAD` is `NULL`, which is wrong, so it needs `COALESCE(LEAD(student) OVER (ORDER BY id), student)` to fall back to itself. That version keeps the ids fixed and moves the students, which is the other way to think about the whole problem, and it handles the odd tail by the natural behaviour of `LEAD` running off the end rather than by a special case.

---

### Walking through the example

Five students, so `MAX(id)` is 5.

| id | odd? | last? | new id | student |
|---|---|---|---|---|
| 1 | yes | no | **2** | Abbot |
| 2 | no | no | **1** | Doris |
| 3 | yes | no | **4** | Emerson |
| 4 | no | no | **3** | Green |
| 5 | yes | **yes** | **5** | Jeames |

Sorting by the new id: seat 1 holds Doris, seat 2 Abbot, seat 3 Green, seat 4 Emerson, seat 5 Jeames.

Jeames is why this is a medium rather than an easy. With an even number of students the special case never fires and a two-branch `CASE` passes.

---

### The query

```sql
SELECT CASE
         WHEN id % 2 = 1 AND id = (SELECT MAX(id) FROM Seat) THEN id
         WHEN id % 2 = 1 THEN id + 1
         ELSE id - 1
       END AS id,
       student
FROM Seat
ORDER BY id;
```

`ORDER BY id` here refers to the **computed** column, not the table's, because `ORDER BY` runs after `SELECT` and the alias shadows the original. That is the clause-order point from [Article Views I](../1-select/4-article-views-i.md), and here it is load-bearing: ordering by the table's `id` would undo the swap.

---

### What the database actually does

Compute the maximum once, scan, evaluate the `CASE` per row, sort by the result.

The sort cannot be avoided. An index on `id` provides the original order, and the output order is a function of `id` rather than `id` itself, so the index cannot supply it. This is non-sargability applied to `ORDER BY`: an index orders rows by the stored value, and `id + 1` for odd rows and `id - 1` for even rows is not monotonic in the stored value, so the index order is useless.

Worth stepping back: this problem is a `SELECT` producing a **rearranged view** of a table, not an `UPDATE` changing it. The students stay where they are on disk; the query reports where they would sit. That distinction is the heart of what a relational query is, and it is why "swap these two rows" is not something SQL offers: rows have no position to swap. They have column values, and order is something a query imposes on the way out.

---

### Remember this

A rearrangement is computed as a new sort key per row and then sorted, because rows have no position to exchange. `CASE` branches are tried in order, so the most specific condition goes first: the odd-and-last case must precede the plain odd case. `ORDER BY` an alias refers to the computed column, which here is exactly what you want.
