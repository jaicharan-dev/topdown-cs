---
id: 2-product-sales-analysis-i
title: "1068. Product Sales Analysis I"
description: "The plain inner join, and reading a composite key for what it tells you about duplicates"
sidebar_position: 2
sidebar_class_name: sidebar-easy
---

<span className="badge badge--success margin-bottom--md">Easy</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Basic Joins</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">INNER JOIN</span>

**Background:** [SQL join types](../../dbms-essential/5-sql-join-types.md) · [primary, unique and foreign keys](../../dbms-essential/2-primary-unique-foreign-key.md)

> **Problem Statement:** `Sales` has `sale_id`, `product_id`, `year`, `quantity` and `price`, with `(sale_id, year)` as its primary key. `Product` has `product_id` and `product_name`. Report the `product_name`, `year` and `price` for each sale.

```text
Sales                                      Product
+---------+------------+------+-------+    +------------+--------------+
| sale_id | product_id | year | price |    | product_id | product_name |
+---------+------------+------+-------+    +------------+--------------+
| 1       | 100        | 2008 | 5000  |    | 100        | Nokia        |
| 2       | 100        | 2009 | 5000  |    | 200        | Apple        |
| 7       | 200        | 2011 | 9000  |    | 300        | Samsung      |
+---------+------------+------+-------+    +------------+--------------+

Output
+--------------+------+-------+
| product_name | year | price |
+--------------+------+-------+
| Nokia        | 2008 | 5000  |
| Nokia        | 2009 | 5000  |
| Apple        | 2011 | 9000  |
+--------------+------+-------+
```

---

### Picture it

A till roll and a catalogue. The till roll records what sold, but it records a product **code**, not a name. The catalogue turns a code into a name. You are asked for a readable till roll, so you look up each code as you go.

That is what almost every join in a normal database is: a stored id being exchanged for the human-readable row it points at. The id is stored rather than the name because storing the name in both places means two copies that can disagree, and the join is the price you pay for not having that problem.

---

### How to think about it

Every sale has a product, so nothing is in danger of being lost and an `INNER JOIN` is right. There is no requirement to keep products that never sold, and Samsung's absence from the output confirms it: Samsung is in the catalogue and not on the till roll, and the expected answer does not mention it.

The join condition is `product_id`, the column the two tables have in common. In `Product` it is the primary key; in `Sales` it is a **foreign key**, a column holding a value that must exist as a key in another table. The join follows that relationship backwards.

Now read the primary keys, because they tell you whether the join can multiply rows:

- `Product` is keyed on `product_id`, so **each code matches exactly one catalogue row.**
- `Sales` is keyed on `(sale_id, year)`, so a sale can appear in several years.

One sale row matches one product row, so the output has one row per sale. **Seven rows in, seven rows out.** Had `Product` listed a code twice, each sale would match twice and the output would silently double, which is the single most common join bug and the reason to look at the keys before trusting a row count.

`Sales` having a composite key is also the quiet reason `sale_id` alone is not enough to identify a row. Sale 1 in 2008 and sale 1 in 2009 would be two different rows, and the first two rows of the example are nearly that.

---

### Walking through the example

| sale | product_id | match | output |
|---|---|---|---|
| 1 | 100 | Nokia | Nokia, 2008, 5000 |
| 2 | 100 | Nokia | Nokia, 2009, 5000 |
| 7 | 200 | Apple | Apple, 2011, 9000 |

Product 300, Samsung, matches nothing on the till roll and is dropped, which is the inner join doing its job.

---

### The query

```sql
SELECT p.product_name, s.year, s.price
FROM Sales s
JOIN Product p
  ON s.product_id = p.product_id;
```

`JOIN` with no qualifier means `INNER JOIN`. Writing the word `INNER` is a style choice and it does not change anything, though spelling it out does make the eye notice when a later query uses `LEFT` instead.

---

### What the database actually does

A join on a foreign key is the case databases are built for and the one they do best. `Product.product_id` is a primary key, so it already has a unique index, which means the engine can take each sale row and **seek** straight to its product: a handful of index page reads rather than a search.

That is why this plan is usually a nested loop with `Sales` driving. Each iteration is a cheap indexed lookup, and there is no setup cost the way there is with a hash join. If `Sales` were enormous the optimiser would switch to a hash join instead, building the hash on `Product` because it is the smaller side and streaming `Sales` past it once.

Notice the query never asks for any of this. You state the relationship, and the engine chooses the strategy from the statistics it keeps about table sizes and value distributions. This is what people mean when they call SQL **declarative**: the query says what the answer is, not how to compute it. The practical consequence is that when a query is slow, the fix is usually giving the optimiser better information, an index or fresher statistics, rather than rewriting the query to be cleverer.

---

### Remember this

An inner join keeps only rows that matched on both sides, which is right whenever every row has a partner and you do not care about the unmatched ones. Read the primary keys before trusting a row count: a join multiplies whenever the matched side is not unique on the join key. A join onto a primary key is cheap, because the key is already indexed.
