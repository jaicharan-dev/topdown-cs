---
id: 3-product-sales-analysis-iii
title: "1070. Product Sales Analysis III"
description: "Greatest n per group again, now keeping every tied row rather than picking one"
sidebar_position: 3
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Sorting and Grouping</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Greatest n per group</span>

**Background:** [window functions](../0-essentials/2-window-functions.md) · [ROW_NUMBER vs RANK vs DENSE_RANK](../../dbms-additional/23-rank-vs-dense-rank-vs-row-number.md) · [CTEs vs subqueries](../../dbms-additional/25-cte-vs-subquery.md)

> **Problem Statement:** `Sales` has `sale_id`, `product_id`, `year`, `quantity` and `price`, keyed on `(sale_id, year)`. Select the `product_id`, `year`, `quantity` and `price` for the **first year** each product was sold.

```text
Input:                                            Output:
+---------+------------+------+----------+-------+ +------------+------+------+-------+
| sale_id | product_id | year | quantity | price | | product_id | year | qty  | price |
+---------+------------+------+----------+-------+ +------------+------+------+-------+
| 1       | 100        | 2008 | 10       | 5000  | | 100        | 2008 | 10   | 5000  |
| 2       | 100        | 2009 | 12       | 5000  | | 200        | 2011 | 15   | 9000  |
| 7       | 200        | 2011 | 15       | 9000  | +------------+------+------+-------+
+---------+------------+------+----------+-------+
```

---

### Picture it

For each product, find the year it first sold, and report **that sale's whole row**: not just the year, but the quantity and price that went with it.

This is [Immediate Food Delivery II](../3-aggregate-functions/7-immediate-food-delivery-ii.md)'s pattern again. Returning to it deliberately is the point, because the two problems differ in one respect that changes which solution is correct, and that difference is the thing actually worth learning.

---

### How to think about it

The trap is the same one as before, and it is worth restating because it is the most common mistake in SQL:

```sql
SELECT product_id, MIN(year), quantity, price   -- wrong
FROM Sales GROUP BY product_id;
```

`MIN(year)` gives the first year. `quantity` and `price` are then unaggregated and ungrouped, so the engine either refuses the query or picks a row arbitrarily. **An aggregate returns a value, not the row that value came from.** Nothing ties the returned quantity to the returned year, and the two can easily come from different sales.

Matching back on the pair is the fix:

```sql
WHERE (product_id, year) IN (
  SELECT product_id, MIN(year) FROM Sales GROUP BY product_id
)
```

**Now the difference from the delivery problem.** There, each customer was guaranteed at most one order on their first date, so picking one row was unambiguous. Here, `Sales` is keyed on `(sale_id, year)`, which does **not** stop a product from having two sales in the same year. If product 100 had sold twice in 2008, both rows are genuinely part of its first year, and the expected output includes both.

That rules out `ROW_NUMBER`:

```sql
ROW_NUMBER() OVER (PARTITION BY product_id ORDER BY year)   -- keeps exactly one, wrong here
RANK()       OVER (PARTITION BY product_id ORDER BY year)   -- keeps all ties, correct here
```

`ROW_NUMBER` always produces 1, 2, 3 and would discard the second 2008 sale. `RANK` gives both of them 1, so filtering `rank = 1` keeps both. `DENSE_RANK` works equally well here, since the two only differ in what number comes after a tie.

So the rule that separates the three:

> `ROW_NUMBER` when you want exactly one row per group. `RANK` or `DENSE_RANK` when you want every row tied for the top.

The `IN` form with the pair has the same tie-keeping behaviour as `RANK`, which is why it is also correct. Ask which behaviour you want before choosing, rather than reaching for whichever you used last.

---

### Walking through the example

| product | years sold | first year | rows to keep |
|---|---|---|---|
| 100 | 2008, 2009 | **2008** | sale 1 |
| 200 | 2011 | **2011** | sale 7 |

Product 100 sold in two years, and only the 2008 row survives, carrying its own quantity of 10 and price of 5000. Note that the 2009 sale has a different quantity, 12, so a query that let the quantity come from the wrong row would return `2008, 12` and look almost right.

---

### The query

```sql
SELECT product_id, year AS first_year, quantity, price
FROM Sales
WHERE (product_id, year) IN (
  SELECT product_id, MIN(year)
  FROM Sales
  GROUP BY product_id
);
```

And with a window function, which reads the table once:

```sql
SELECT product_id, year AS first_year, quantity, price
FROM (
  SELECT *, RANK() OVER (PARTITION BY product_id ORDER BY year) AS rk
  FROM Sales
) t
WHERE rk = 1;
```

---

### What the database actually does

The `IN` form reads `Sales` twice: once to build the per-product minimums, once to test each row against them. The engine usually turns the `IN` into a semi join, a join that stops at the first match rather than producing a row per match, so a product appearing many times in the subquery result costs nothing extra.

The window form reads it once, sorting by `(product_id, year)` and walking through: at each product boundary the rank resets, and rows sharing the lowest year all get 1.

The row-constructor syntax `(a, b) IN (SELECT x, y ...)` is worth knowing because it is the concise way to match on a compound key, and it is standard SQL that MySQL and PostgreSQL both support. SQL Server does not, and there the equivalent is a join against the aggregated subquery:

```sql
JOIN (SELECT product_id, MIN(year) AS first_year FROM Sales GROUP BY product_id) f
  ON s.product_id = f.product_id AND s.year = f.first_year
```

That form is the most portable and arguably the clearest about what is happening: build a small table of first years, then join the real rows onto it. It is worth being able to write all three, because you will read all three.

An index on `(product_id, year)` serves every version well: it provides the minimum per product without a scan, and it supplies the window function's ordering without a sort.

---

### Remember this

An aggregate gives a value, not its row, so fetching the rest of the row needs a match back on the key or a window function. `ROW_NUMBER` keeps exactly one row per group and `RANK` keeps all the ties, and which is correct depends on whether the question's definition of first can match more than one row. Check the primary key to find out.
