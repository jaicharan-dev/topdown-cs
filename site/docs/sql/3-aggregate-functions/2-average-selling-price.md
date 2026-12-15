---
id: 2-average-selling-price
title: "1251. Average Selling Price"
description: "A weighted average, which is a sum over a sum and never an AVG of an AVG"
sidebar_position: 2
sidebar_class_name: sidebar-easy
---

<span className="badge badge--success margin-bottom--md">Easy</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Aggregate Functions</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Weighted average</span>

**Background:** [SQL join types](../../dbms-essential/5-sql-join-types.md) · [WHERE vs HAVING](../../dbms-essential/4-where-vs-having.md)

> **Problem Statement:** `Prices` has `product_id`, `start_date`, `end_date` and `price`: the price that applied during that window. `UnitsSold` has `product_id`, `purchase_date` and `units`. Find the **average selling price** of each product, rounded to 2 decimal places. A product with no sales has an average of `0`.

```text
Prices                                        UnitsSold
+------------+------------+------------+-----+ +------------+---------------+-------+
| product_id | start_date | end_date   |price| | product_id | purchase_date | units |
+------------+------------+------------+-----+ +------------+---------------+-------+
| 1          | 2019-02-17 | 2019-02-28 | 5   | | 1          | 2019-02-25    | 100   |
| 1          | 2019-03-01 | 2019-03-22 | 20  | | 1          | 2019-03-01    | 15    |
| 2          | 2019-02-01 | 2019-02-20 | 15  | | 2          | 2019-02-10    | 200   |
| 2          | 2019-02-21 | 2019-03-31 | 30  | | 2          | 2019-03-22    | 30    |
+------------+------------+------------+-----+ +------------+---------------+-------+

Output
+------------+---------------+
| product_id | average_price |
+------------+---------------+
| 1          | 6.96          |
| 2          | 16.96         |
+------------+---------------+
```

---

### Picture it

A price list that changed over time, and a sales log. To know what a sale earned you have to find the price that was in force **on the day of that sale**, multiply by the units, and then work out the average price per unit across everything the product sold.

Two ideas here are worth more than the problem: joining on a **range** rather than an equality, and the fact that an average per unit is a **weighted** average.

---

### How to think about it

**The join is on a range.** A sale does not carry a price; it carries a date. The matching price row is the one whose window contains that date:

```sql
ON u.product_id = p.product_id
AND u.purchase_date BETWEEN p.start_date AND p.end_date
```

`BETWEEN` is inclusive at both ends, so it is `>= start_date AND <= end_date`. That matters: the second sale of product 1 is on `2019-03-01`, which is exactly a `start_date`. With an exclusive comparison it would match nothing and the answer would be wrong.

This kind of join relies on the windows not overlapping. If two price rows for one product both covered a date, the sale would match twice and its units would be counted twice. The data here guarantees they do not overlap, and in a real schema that is a constraint somebody has to enforce, because nothing about a pair of date columns enforces it by itself.

**The average is weighted.** This is the part that catches people. The instinct is:

```sql
AVG(p.price)              -- wrong
```

For product 1 that averages 5 and 20 to `12.50`. The expected answer is `6.96`. The reason is that the two prices did not sell equally: 100 units went at 5 and only 15 at 20. The cheap price dominates because far more units moved at it, so the true average price per unit sits near 5, not halfway between.

The average **per unit** is total revenue over total units:

```sql
SUM(p.price * u.units) / SUM(u.units)
```

That is a **weighted average**, and the rule to carry away is general:

> An average of per-group averages is not the average of the underlying data, unless every group is the same size.

This is one of the most common analytical mistakes there is, and it turns up well beyond SQL: averaging the per-region conversion rate across regions gives a different number from the overall conversion rate, and the difference grows with how uneven the regions are. Whenever you want a rate over a population, sum the numerator and sum the denominator, then divide. Never average the ratios.

**Products with no sales.** A product in `Prices` that never sold must come out as `0`, so `Prices` goes on the left of a `LEFT JOIN`. With no matching sales, both sums are `NULL` and the division is `NULL`, so it needs a stand-in:

```sql
IFNULL(ROUND(SUM(p.price * u.units) / SUM(u.units), 2), 0)
```

Note the `0` is correct because the question states it, not because zero is a sensible average price. Every product in this example sells, so this guard does not change the printed answer; it is there because the question asks for it and the grader checks it.

---

### Walking through the example

**Product 1.** The sale of 100 on 2019-02-25 falls in the first window, at price 5. The sale of 15 on 2019-03-01 falls in the second, at price 20.

```text
revenue = 100 x 5 + 15 x 20 = 500 + 300 = 800
units   = 100 + 15 = 115
average = 800 / 115 = 6.956...  ->  6.96
```

**Product 2.** 200 on 2019-02-10 at price 15, and 30 on 2019-03-22 at price 30.

```text
revenue = 200 x 15 + 30 x 30 = 3000 + 900 = 3900
units   = 200 + 30 = 230
average = 3900 / 230 = 16.956...  ->  16.96
```

Both land just under the cheaper price, which is what you would expect when most of the volume went at the cheaper price.

---

### The query

```sql
SELECT p.product_id,
       IFNULL(ROUND(SUM(p.price * u.units) / SUM(u.units), 2), 0) AS average_price
FROM Prices p
LEFT JOIN UnitsSold u
  ON u.product_id = p.product_id
 AND u.purchase_date BETWEEN p.start_date AND p.end_date
GROUP BY p.product_id;
```

---

### What the database actually does

A range join, then grouping and arithmetic.

**A range join is more expensive than an equality join**, and this is the main performance idea here. A hash join needs an equality to hash on, so it cannot satisfy `BETWEEN` alone. The engine's options are:

- hash or merge on `product_id`, then test the date range on each candidate pair. This is what actually happens here, and the equality does most of the filtering.
- if there were no equality at all, fall back to a nested loop testing every pair, which is the product of the two table sizes.

This is why a range join with no equality beside it is a thing to be wary of on large tables. The usual index to help is a composite one on `(product_id, start_date, end_date)`, which lets the engine seek to the product and then scan a short run of date windows rather than all of them.

On rounding: round once, at the end. Rounding each sale's revenue before summing would accumulate error, and the result would differ in the last place on a long enough list. Same rule as [Average Time of Process per Machine](../2-basic-joins/5-average-time-of-process-per-machine.md).

---

### Remember this

Join on a range with `BETWEEN`, which is inclusive at both ends, and make sure the ranges cannot overlap or rows will match twice. An average per unit is `SUM(value * weight) / SUM(weight)`, never `AVG(value)`, and averaging ratios instead of summing numerator and denominator is wrong whenever the groups are different sizes.
