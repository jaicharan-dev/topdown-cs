---
id: 7-customers-who-bought-all-products
title: "1045. Customers Who Bought All Products"
description: "Relational division, the for all question that SQL has no keyword for"
sidebar_position: 7
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Sorting and Grouping</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Relational division</span>

**Background:** [WHERE vs HAVING](../../dbms-essential/4-where-vs-having.md) · [SQL join types](../../dbms-essential/5-sql-join-types.md) · [CTEs vs subqueries](../../dbms-additional/25-cte-vs-subquery.md)

> **Problem Statement:** `Customer` has `customer_id` and `product_key`, with duplicates allowed. `Product` has `product_key` as its primary key. Report the ids of the customers who bought **all** the products in `Product`.

```text
Customer                     Product          Output
+-------------+-------------+ +-------------+ +-------------+
| customer_id | product_key | | product_key | | customer_id |
+-------------+-------------+ +-------------+ +-------------+
| 1           | 5           | | 5           | | 1           |
| 2           | 6           | | 6           | | 3           |
| 3           | 5           | +-------------+ +-------------+
| 3           | 6           |
| 1           | 6           |
+-------------+-------------+
```

---

### Primary idea

SQL has `EXISTS` for "there is at least one", and nothing for "for all". Every question of the form **bought all the products**, **passed every exam**, **worked on every project** has to be rewritten into something SQL can express, and there are exactly two standard rewrites. This pattern is called **relational division**, because it is the inverse of the cross join: the cross join built every pairing, and this finds the rows that have the complete set of them.

---

### Picture it

A shopping history and a product catalogue of two items. A customer qualifies only if their history covers the whole catalogue.

The instinct is to look at each customer and check the list off. SQL cannot iterate like that, so the question has to change shape.

---

### How to think about it

**Rewrite one: count the distinct products each customer bought, and compare to the catalogue size.**

If a customer bought `n` distinct products and the catalogue has `n` products, they bought all of them. This works because every `product_key` in `Customer` is guaranteed to exist in `Product`, so a customer cannot pad their count with something off-catalogue.

```sql
SELECT customer_id
FROM Customer
GROUP BY customer_id
HAVING COUNT(DISTINCT product_key) = (SELECT COUNT(*) FROM Product);
```

`DISTINCT` is **required**. The table allows duplicates, so a customer who bought product 5 three times has three rows, and a plain `COUNT(*)` of 3 would match a catalogue of 3 while they had only ever bought one product. That is a wrong answer that looks right, and it is the single thing to get correct in this problem.

The scalar subquery `(SELECT COUNT(*) FROM Product)` is uncorrelated and evaluated once, exactly as in [Percentage of Users Attended a Contest](../3-aggregate-functions/4-percentage-of-users-attended-a-contest.md).

**Rewrite two: there is no product this customer did not buy.**

"For all x, P(x)" is logically the same as "there is no x where P(x) is false". That identity is the general escape from the missing `FOR ALL`, and it becomes a doubly nested `NOT EXISTS`:

```sql
SELECT DISTINCT c.customer_id
FROM Customer c
WHERE NOT EXISTS (
  SELECT 1 FROM Product p
  WHERE NOT EXISTS (
    SELECT 1 FROM Customer c2
    WHERE c2.customer_id = c.customer_id AND c2.product_key = p.product_key
  )
);
```

Read it from the inside out: *this customer bought this product* / *there is a product this customer did not buy* / *there is no such product*. It is hard to read and it is completely general, which is the trade. It also handles the case the counting version does not: if `Customer` could contain a `product_key` absent from `Product`, the counting version could over-count and this version would still be right.

Use the counting form when the foreign key guarantees the values line up, which is nearly always. Know the `NOT EXISTS` form, because it is what you fall back to when the guarantee is missing, and because recognising double negation as the shape of a *for all* is worth more than either query.

---

### Walking through the example

The catalogue has 2 products.

| customer | rows | distinct products | = 2? |
|---|---|---|---|
| 1 | 5, 6 | `{5, 6}` → 2 | **yes** |
| 2 | 6 | `{6}` → 1 | no |
| 3 | 5, 6 | `{5, 6}` → 2 | **yes** |

Customers 1 and 3.

Customer 2 bought only product 6 and is correctly excluded. The example has no duplicate purchase in it, which means a solution using `COUNT(*)` instead of `COUNT(DISTINCT ...)` passes the visible example and fails the hidden tests. Worth remembering that the printed example is usually the easy case.

---

### The query

```sql
SELECT customer_id
FROM Customer
GROUP BY customer_id
HAVING COUNT(DISTINCT product_key) = (SELECT COUNT(*) FROM Product);
```

---

### What the database actually does

Count the catalogue once, then hash aggregate `Customer` by id maintaining a distinct set per customer, then compare each to the constant.

The cost is the distinct set per group, the same consideration as in [Number of Unique Subjects Taught by Each Teacher](../4-sorting-and-grouping/1-number-of-unique-subjects-taught-by-each-teacher.md): memory grows with the number of distinct products per customer rather than staying fixed. For a retail catalogue of a hundred thousand items and millions of customers, this is the part that hurts, and the usual industrial answer is a bitmap per customer rather than a set.

The `NOT EXISTS` version has a very different profile. It is a nested loop whose inner query can **stop at the first product the customer is missing**, so a customer who bought nothing is rejected after one probe. With an index on `(customer_id, product_key)` each probe is a seek. On wide catalogues where most customers fail early, that early exit can beat the counting version, which has to build the full distinct set for every customer before it can reject them.

Which is faster therefore depends on the data rather than on the syntax. The counting version is the one to write first because it is readable, and the `NOT EXISTS` version is what you try when it is too slow.

---

### Remember this

SQL has no *for all*, so a question asking for rows covering a complete set becomes either a count compared against the size of that set, or a doubly nested `NOT EXISTS` meaning "there is nothing missing". With the counting form, `COUNT(DISTINCT ...)` is mandatory whenever the table allows duplicates, and the printed example will usually not expose the difference.
