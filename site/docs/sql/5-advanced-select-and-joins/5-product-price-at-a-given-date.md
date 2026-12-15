---
id: 5-product-price-at-a-given-date
title: "1164. Product Price at a Given Date"
description: "The latest change before a date, plus a default for products that never changed"
sidebar_position: 5
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Advanced Select and Joins</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Point in time</span>

**Background:** [window functions](../0-essentials/2-window-functions.md) · [dates and times](../0-essentials/5-dates-and-times.md) · [ROW_NUMBER vs RANK vs DENSE_RANK](../../dbms-additional/23-rank-vs-dense-rank-vs-row-number.md)

> **Problem Statement:** `Products` has `product_id`, `new_price` and `change_date`, keyed on `(product_id, change_date)`. Find the price of **all products** on **2019-08-16**. Assume every product cost **10** before its first change.

```text
Input:                                  Output:
+------------+-----------+-------------+ +------------+-------+
| product_id | new_price | change_date | | product_id | price |
+------------+-----------+-------------+ +------------+-------+
| 1          | 20        | 2019-08-14  | | 2          | 50    |
| 2          | 50        | 2019-08-14  | | 1          | 35    |
| 1          | 30        | 2019-08-15  | | 3          | 10    |
| 1          | 35        | 2019-08-16  | +------------+-------+
| 2          | 65        | 2019-08-17  |
| 3          | 20        | 2019-08-18  |
+------------+-----------+-------------+
```

---

### Picture it

A price change log rather than a price list. To know what something cost on a given day you find its **most recent change on or before that day**. If there isn't one, it never changed by then, so it is still at the opening price of 10.

This is a **point in time** query, and it is one of the most practically useful shapes in this whole list. Any system storing changes rather than current state answers questions this way: account balances, feature flags, subscription tiers, prices.

---

### How to think about it

Three parts, and each is a pattern you have met.

**1. The most recent change on or before the date.** Filter to changes up to 2019-08-16, then take the latest per product. That is greatest n per group from [Immediate Food Delivery II](../3-aggregate-functions/7-immediate-food-delivery-ii.md), with `MAX` instead of `MIN`:

```sql
SELECT product_id, MAX(change_date) AS d
FROM Products
WHERE change_date <= '2019-08-16'
GROUP BY product_id
```

**On or before** includes the date itself. Product 1 changed to 35 **on** 2019-08-16 and the expected answer is 35, so the comparison is `<=`. With `<` the answer would be 30, and nothing would look wrong.

**2. Fetch the price from that row.** `MAX(change_date)` gives the date, not the price, which is the recurring point: an aggregate returns a value and not its row. Match back on the pair, or use `ROW_NUMBER`:

```sql
ROW_NUMBER() OVER (PARTITION BY product_id ORDER BY change_date DESC)
```

and keep number 1. `DESC` because the latest is wanted. The composite key guarantees one row per product per date, so there can be no tie and `ROW_NUMBER` is safe.

**3. The products with no change yet.** Product 3's only change is 2019-08-18, after the date, so step 1 finds nothing for it. It must still appear, at 10. So the query starts from **all products** and left joins the prices on:

```sql
FROM (SELECT DISTINCT product_id FROM Products) all_p
LEFT JOIN ...
```

`SELECT DISTINCT product_id FROM Products` stands in for a products table the schema does not have. Then `IFNULL(price, 10)` supplies the default.

The structure is worth naming because it recurs: **take the full population, left join the thing that may be missing, supply a default.** [Students and Examinations](../2-basic-joins/7-students-and-examinations.md) built the population with a `CROSS JOIN`; here it comes from a `DISTINCT`. Same idea, which is that a query cannot report a row that does not exist, so the row has to be created before the data is attached.

---

### Walking through the example

| product | changes on or before 08-16 | latest | price |
|---|---|---|---|
| 1 | 08-14 → 20, 08-15 → 30, 08-16 → 35 | **08-16** | **35** |
| 2 | 08-14 → 50 | **08-14** | **50** |
| 3 | none (its only change is 08-18) | none | **10**, the default |

Each product exercises a different branch. Product 1 has several changes including one exactly on the boundary. Product 2 has an earlier change and a later one, and the later one at 65 on 08-17 must be ignored, which catches any solution taking the latest change overall rather than the latest before the date. Product 3 has no qualifying change and takes the default.

---

### The query

```sql
SELECT p.product_id,
       IFNULL(c.new_price, 10) AS price
FROM (SELECT DISTINCT product_id FROM Products) p
LEFT JOIN (
  SELECT product_id, new_price,
         ROW_NUMBER() OVER (PARTITION BY product_id
                            ORDER BY change_date DESC) AS rn
  FROM Products
  WHERE change_date <= '2019-08-16'
) c
  ON c.product_id = p.product_id AND c.rn = 1;
```

A shorter equivalent, using `UNION ALL` for the two disjoint cases as in [Primary Department for Each Employee](../5-advanced-select-and-joins/2-primary-department-for-each-employee.md):

```sql
SELECT product_id, new_price AS price
FROM Products
WHERE (product_id, change_date) IN (
  SELECT product_id, MAX(change_date) FROM Products
  WHERE change_date <= '2019-08-16' GROUP BY product_id
)
UNION ALL
SELECT DISTINCT product_id, 10
FROM Products
WHERE product_id NOT IN (
  SELECT product_id FROM Products WHERE change_date <= '2019-08-16'
);
```

The first is one pass and keeps the default in one place. The second reads more like the two sentences of the question. Both are defensible; the first is what I would keep.

---

### What the database actually does

Filter by date, rank within each product, keep the top one, then outer join onto the product list.

The index that matters is on `(product_id, change_date)`, which the primary key already provides. With it, finding each product's latest change before a date is a **backward seek**: position at `(product, '2019-08-16')` in the index and step back one entry. No scan, no sort, no ranking. That is why this shape is efficient even on a large change log, and why the key's column order matters: `(change_date, product_id)` would not support it.

Worth knowing about the second query above: `NOT IN` is used there against a subquery on `product_id`, which is non-nullable, so it is safe. Had that column been nullable, `NOT IN` would return nothing at all, which is the trap from [Customer Who Visited but Did Not Make Any Transactions](../2-basic-joins/3-customer-who-visited-but-did-not-make-any-transactions.md). `NOT EXISTS` would be the safer habit.

On the default of 10: it is a **business rule living in the query**, which is worth noticing as a design smell rather than a technique. A real schema would carry an opening price row per product so that the log was complete and no query needed to know the magic number. Every place that queries this table has to remember the 10, and the day one of them forgets, the numbers disagree and nobody can tell which is right.

---

### Remember this

A point in time query is the latest change on or before the date, which is greatest n per group with `MAX` and `ORDER BY ... DESC`. Read the boundary carefully: "on" means `<=`. Rows that have no data yet cannot appear unless you start from the full population and left join, then supply the default. A composite key ordered `(entity, date)` makes the whole thing a seek.
