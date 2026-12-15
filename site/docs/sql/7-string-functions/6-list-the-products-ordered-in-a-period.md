---
id: 6-list-the-products-ordered-in-a-period
title: "1327. List the Products Ordered in a Period"
description: "Filtering rows before the group and the total after, in one query"
sidebar_position: 6
sidebar_class_name: sidebar-easy
---

<span className="badge badge--success margin-bottom--md">Easy</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">String Functions</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">WHERE vs HAVING</span>

**Background:** [WHERE vs HAVING](../../dbms-essential/4-where-vs-having.md) · [how indexes work](../../dbms-essential/17-database-indexes-internal-data-structures.md)

> **Problem Statement:** `Products` has `product_id`, `product_name` and `product_category`. `Orders` has `product_id`, `order_date` and `unit`. Get the names of the products with **at least 100 units ordered in February 2020**, and the amount.

```text
Products (abridged)              Orders (abridged)             Output
+----+-------------+             +------------+------------+-- +--------------+--------+
| id | name        |             | product_id | order_date |u  | product_name | unit   |
+----+-------------+             +------------+------------+-- +--------------+--------+
| 1  | Leetcode S.  |            | 1          | 2020-02-05 |60 | Leetcode S.  | 100    |
| 2  | Leetcode W.  |            | 1          | 2020-02-10 |70 | Leetcode W.  | 450    |
| 3  | Leetcode PS  |            | 2          | 2020-01-18 |30 | +------------+--------+
+----+-------------+             | 2          | 2020-02-11 |80 |
                                 | 3          | 2020-02-17 |2  |
                                 +------------+------------+---+
```

---

### Picture it

An order book. You want the products that moved at least 100 units **during February**, with how many they moved.

Two conditions, and they belong in two different clauses, which is the entire point of the problem. The month restricts which **orders** count. The 100 restricts which **products** count, after their February orders have been added up.

---

### How to think about it

The clause-order list from [Managers with at Least 5 Direct Reports](../2-basic-joins/8-managers-with-at-least-5-direct-reports.md) answers this directly:

```text
FROM -> WHERE -> GROUP BY -> HAVING -> SELECT -> ORDER BY
```

- **The month is a property of an individual order row**, which exists before grouping, so it goes in `WHERE`.
- **The 100 units is a property of the sum**, which does not exist until after grouping, so it goes in `HAVING`.

```sql
WHERE o.order_date >= '2020-02-01' AND o.order_date < '2020-03-01'
GROUP BY o.product_id, p.product_name
HAVING SUM(o.unit) >= 100
```

Swapping them does not work in either direction. `WHERE SUM(...) >= 100` is an error, because no sum exists yet. `HAVING order_date >= ...` is accepted by MySQL and is wrong: the date is not aggregated, so the condition applies to an arbitrary row of the group rather than to each one. Either a product is dropped that should not be or vice versa, with no error.

**Why the month cannot go in `HAVING` even in principle.** The sum must be over February's orders only. Product 2 ordered 30 units in January and 80 in February. Including January gives 110, which clears 100, and the expected answer excludes product 2 entirely. Filtering before grouping is what makes the sum mean the right thing, and this example is built to catch exactly that mistake.

**The date range.** Half-open again, `>= '2020-02-01' AND < '2020-03-01'`, for the reasons from [Movie Rating](../6-subqueries/3-movie-rating.md): it needs no knowledge of February's length, it is right in a leap year, and it does not truncate at midnight if the column is a `DATETIME`.

**"At least 100" is `>= 100`.** Product 1 totals exactly 100 and is in the answer, so the boundary is load-bearing, as in [Classes More Than 5 Students](../4-sorting-and-grouping/4-classes-more-than-5-students.md).

The join is inner, since a product with no February orders should not appear and an order always names a real product.

---

### Walking through the example

| product | orders | in February? | February total | ≥ 100? |
|---|---|---|---|---|
| 1 Leetcode Solutions | 60 on 02-05, 70 on 02-10 | both | **130** | **yes** |
| 2 Leetcode Workbook | 30 on 01-18, 80 on 02-11 | only the second | **80** | no |
| 3 Leetcode PS | 2 on 02-17 | yes | 2 | no |

Each product fails or passes differently. Product 3 is in February and simply too small. Product 2 is large enough only if you let January in. Product 1 passes on both counts.

The output above shows 100 and 450 rather than these totals, because LeetCode's full input has more order rows than the abridged table here; the structure is what matters, and the method gives the right answer on the full data.

---

### The query

```sql
SELECT p.product_name,
       SUM(o.unit) AS unit
FROM Orders o
JOIN Products p ON p.product_id = o.product_id
WHERE o.order_date >= '2020-02-01'
  AND o.order_date <  '2020-03-01'
GROUP BY o.product_id, p.product_name
HAVING SUM(o.unit) >= 100;
```

Grouping by `product_id` as well as the name is the point from Managers with at Least 5 Direct Reports: two products could share a name, and grouping by the label alone would merge their totals.

---

### What the database actually does

Filter the orders by date, join to products, group, sum, filter the groups.

The order in that sentence is the performance story. Filtering **before** the join means the join operates on February's orders rather than on all of history, so the number of rows flowing through the expensive part is as small as it can be. An optimiser does this reordering for you, a transformation called **predicate pushdown**: it moves a filter as close to the data source as it can, because every row eliminated early is a row that costs nothing later.

That is also why keeping the function off `order_date` matters, as in [User Activity for the Past 30 Days I](../4-sorting-and-grouping/2-user-activity-for-the-past-30-days-i.md). With a bare column and an index, the engine seeks to 2020-02-01 and scans one month. With `WHERE MONTH(order_date) = 2`, it reads every order ever placed, computes a month for each, and discards almost all of them, and it would also wrongly include February of every other year.

`HAVING` cannot be pushed down, by definition: it needs the completed sums. So the useful instinct is that **anything expressible in `WHERE` should be in `WHERE`**, since only those conditions can reduce work early. A condition in `HAVING` that does not mention an aggregate is both slower and, for an outer join or a multi-row group, potentially wrong.

---

### Remember this

A condition on individual rows goes in `WHERE` and a condition on an aggregate goes in `HAVING`, and the choice changes the answer rather than only the speed: filtering the month after grouping would sum the wrong orders. Put everything you can in `WHERE`, because only those conditions reduce the rows before the join and the grouping.
