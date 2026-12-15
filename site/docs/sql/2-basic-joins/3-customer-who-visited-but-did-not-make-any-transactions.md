---
id: 3-customer-who-visited-but-did-not-make-any-transactions
title: "1581. Customer Who Visited but Did Not Make Any Transactions"
description: "The anti join, the one pattern for finding rows that are missing from somewhere else"
sidebar_position: 3
sidebar_class_name: sidebar-easy
---

<span className="badge badge--success margin-bottom--md">Easy</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Basic Joins</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Anti join</span>

**Background:** [NULL and three-valued logic](../0-essentials/1-null-and-three-valued-logic.md) · [SQL join types](../../dbms-essential/5-sql-join-types.md) · [CTEs vs subqueries](../../dbms-additional/25-cte-vs-subquery.md)

> **Problem Statement:** `Visits` has `visit_id` and `customer_id`. `Transactions` has `transaction_id`, `visit_id` and `amount`. Find the users who visited **without making any transactions**, and how many times each of them did so. Return `customer_id` and `count_no_trans`, in any order.

```text
Visits                     Transactions                   Output
+----------+-------------+ +----------------+----------+  +-------------+----------------+
| visit_id | customer_id | | transaction_id | visit_id |  | customer_id | count_no_trans |
+----------+-------------+ +----------------+----------+  +-------------+----------------+
| 1        | 23          | | 2              | 5        |  | 54          | 2              |
| 2        | 9           | | 3              | 5        |  | 30          | 1              |
| 4        | 30          | | 9              | 5        |  | 96          | 1              |
| 5        | 54          | | 12             | 1        |  | 9           | 1              |
| 6        | 96          | | 13             | 2        |  +-------------+----------------+
| 7        | 54          | +----------------+----------+
| 8        | 54          |
+----------+-------------+
```

---

### Picture it

A shop door counter and a till. The door counter records every visit. The till records every sale, tagged with the visit it belonged to.

You want the **window shoppers**: visits that came in and left without buying. Then you want to know which customers do that, and how often.

The important move is noticing you are looking for an **absence**. A join finds things that match. Finding things that do not match needs one extra step, and it is the same extra step every time.

---

### How to think about it

The pattern is called an **anti join**, and it is built in two parts:

1. `LEFT JOIN` the table you are searching to the table you want them to be absent from. Every visit survives, and a visit with no transaction gets `NULL` in the transaction columns.
2. Keep only the rows where those columns came back `NULL`.

```sql
FROM Visits v
LEFT JOIN Transactions t ON v.visit_id = t.visit_id
WHERE t.transaction_id IS NULL
```

The `WHERE` is doing something slightly unusual, and it is worth seeing clearly. It is **not** filtering on data: `transaction_id` is a primary key and is never null in the table. The only way it can be null here is if the `LEFT JOIN` manufactured it for a visit that matched nothing. So the condition reads "keep the rows where the join failed".

This is the one case where testing a joined column for `IS NULL` is the point rather than a mistake, and it is why **the column you test must come from the right table and must be one that is never null there.** A nullable column cannot distinguish "no match" from "matched a row whose value is null". A primary key is the safe choice, every time.

Earlier, in [Find Customer Referee](../1-select/2-find-customer-referee.md), the lesson was that `NULL` silently drops rows you wanted. Here the same mechanism is the tool. Both come from the same fact: `NULL` means absence, and a `LEFT JOIN` creates absence where there was no match.

With the window-shopping visits identified, the rest is counting. `GROUP BY customer_id` collapses each customer's visits into one row, and `COUNT(*)` says how many were collapsed.

---

### Walking through the example

| visit | customer | transactions for this visit | kept? |
|---|---|---|---|
| 1 | 23 | 12 | no |
| 2 | 9 | 13 | no |
| 4 | 30 | none | **yes** |
| 5 | 54 | 2, 3, 9 | no |
| 6 | 96 | none | **yes** |
| 7 | 54 | none | **yes** |
| 8 | 54 | none | **yes** |

Four visits survive, belonging to customers 30, 96, 54 and 54. Grouping gives 54 twice, 30 once, 96 once.

Customer 54 is the interesting one. Visit 5 produced three transactions, so 54 is not a pure window shopper, but visits 7 and 8 produced none. The question asks about visits rather than customers, and 54 is correctly counted as 2. Had the question asked for customers who never bought anything at all, 54 would be excluded, and the query would be a different one. Reading which of those two a question wants is most of the work in this kind of problem.

Note also that visit 5 matching three transactions would have produced three rows if any had survived. The anti join filter removes them, so the multiplication never reaches the count. If you ever write this pattern without the `IS NULL`, the count will be wrong in exactly that way.

---

### The query

```sql
SELECT v.customer_id, COUNT(*) AS count_no_trans
FROM Visits v
LEFT JOIN Transactions t
  ON v.visit_id = t.visit_id
WHERE t.transaction_id IS NULL
GROUP BY v.customer_id;
```

---

### What the database actually does

Join, filter, group. A good optimiser recognises the whole shape as an anti join and runs it as one operation, discarding matched rows as it finds them rather than building them and throwing them away afterwards.

Two other ways to write the same thing, both worth recognising:

```sql
WHERE v.visit_id NOT IN (SELECT visit_id FROM Transactions)   -- careful
WHERE NOT EXISTS (SELECT 1 FROM Transactions t WHERE t.visit_id = v.visit_id)
```

`NOT EXISTS` is equivalent to the `LEFT JOIN` version, and it can stop at the first match rather than finding all of them.

**`NOT IN` has a trap that `NOT EXISTS` does not**, and it is the `NULL` rule again. If the subquery returns even one `NULL`, `NOT IN` returns no rows at all, because asking whether a value is "not among" a set containing an unknown can never be definitively true. The query does not error. It returns nothing, which looks like a correct answer meaning "none found". `visit_id` is not nullable here so it happens to be safe, but the habit worth forming is to reach for `NOT EXISTS`, which behaves the same way whether nulls are present or not.

---

### Remember this

To find rows missing from another table, `LEFT JOIN` and keep the rows where the right side came back `NULL`. Test a column that is never null in the right table, normally its primary key, so that `NULL` can only mean the join failed. Prefer `NOT EXISTS` to `NOT IN`, because a single `NULL` in the subquery makes `NOT IN` return nothing at all without any error.
