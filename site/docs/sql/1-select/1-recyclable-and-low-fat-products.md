---
id: 1-recyclable-and-low-fat-products
title: "1757. Recyclable and Low Fat Products"
description: "Two conditions joined by AND, and the habit of reading the question's and literally"
sidebar_position: 1
sidebar_class_name: sidebar-easy
---

<span className="badge badge--success margin-bottom--md">Easy</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Select</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">WHERE</span>

**Background:** [sargability](../0-essentials/6-sargability.md) · [how indexes work](../../dbms-essential/17-database-indexes-internal-data-structures.md) · [composite index column order](../../dbms-additional/21-composite-index-column-order.md)

> **Problem Statement:** Table `Products` has a `product_id`, and two columns `low_fats` and `recyclable` that each hold `'Y'` or `'N'`. Find the ids of products that are both low fat and recyclable.

```text
Products
+-------------+------+
| product_id  | 0    |
| low_fats    | ENUM |  'Y' or 'N'
| recyclable  | ENUM |  'Y' or 'N'
+-------------+------+

Input:                          Output:
+----+----------+------------+  +------------+
| id | low_fats | recyclable |  | product_id |
+----+----------+------------+  +------------+
| 0  | Y        | N          |  | 1          |
| 1  | Y        | Y          |  | 3          |
| 2  | N        | Y          |  +------------+
| 3  | Y        | Y          |
| 4  | N        | N          |
+----+----------+------------+
```

---

### Picture it

A shelf of products and two stickers. One sticker says low fat, the other says recyclable. You are asked for the products carrying **both** stickers.

That is the whole question, and the only way to get it wrong is to reach for something cleverer than the sentence you were given.

---

### How to think about it

A `SELECT` has three parts worth separating in your head before you type anything:

1. **Which table** the rows come from.
2. **Which rows** you keep.
3. **Which columns** you show.

Here they are: `Products`, the rows with both flags set to `'Y'`, and just `product_id`.

The word that decides the filter is **and**. The question says low fat *and* recyclable, so the two conditions are joined with `AND`, and a row has to satisfy both to survive. If the question had said *or*, a row satisfying either would survive, and the answer would be a different set.

The values are the strings `'Y'` and `'N'`, not the booleans `true` and `false`, so they go in single quotes. Double quotes mean an identifier in standard SQL, which is a different thing entirely and a habit worth getting right now rather than at the point where it starts producing confusing errors.

---

### Walking through the example

Five rows, tested one at a time.

| id | low_fats | recyclable | both? |
|---|---|---|---|
| 0 | Y | N | no, fails the second |
| 1 | Y | Y | **yes** |
| 2 | N | Y | no, fails the first |
| 3 | Y | Y | **yes** |
| 4 | N | N | no, fails both |

Two rows survive, and the answer is their ids: `1` and `3`.

---

### The query

```sql
SELECT product_id
FROM Products
WHERE low_fats = 'Y'
  AND recyclable = 'Y';
```

---

### What the database actually does

It reads `Products` and tests each row against the `WHERE` clause, keeping the ones that pass and projecting only the column asked for. On a table of this size that is a full scan, and a full scan is the right plan: with no index on either column there is nothing to look things up in, and even with one, a condition that matches a large fraction of the table is cheaper to answer by reading the table than by bouncing through an index.

Worth knowing for later: `AND` short circuits in most engines, so a row failing the first test is not tested against the second. It does not change the answer and it is not something you should write your query around, because the optimiser reorders conditions freely.

No `ORDER BY` here, so the rows come back in whatever order the engine finds them. **Never rely on that.** A result without `ORDER BY` has no defined order, and the fact that it looks sorted today is an accident of the storage layout. This problem accepts any order; when one does not, the ordering has to be asked for.

---

### Remember this

Read the question's conjunctions literally: *and* is `AND`, *or* is `OR`, and that one word decides the whole filter. String literals take single quotes, because double quotes name a column. A result set has no order unless you give it one with `ORDER BY`.
