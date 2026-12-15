---
id: 7-immediate-food-delivery-ii
title: "1174. Immediate Food Delivery II"
description: "Picking each customer's first row, which is the most reused pattern in SQL"
sidebar_position: 7
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Aggregate Functions</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Greatest n per group</span>

**Background:** [window functions](../0-essentials/2-window-functions.md) · [ROW_NUMBER vs RANK vs DENSE_RANK](../../dbms-additional/23-rank-vs-dense-rank-vs-row-number.md) · [CTEs vs subqueries](../../dbms-additional/25-cte-vs-subquery.md)

> **Problem Statement:** `Delivery` has `delivery_id`, `customer_id`, `order_date` and `customer_pref_delivery_date`. An order is **immediate** if the preferred date equals the order date, and **scheduled** otherwise. Find the percentage of immediate orders among the **first order of every customer**, rounded to 2 decimal places.

```text
Input:                                                Output:
+----+----------+------------+--------------------+   +----------------------+
| id | customer | order_date | pref_delivery_date |   | immediate_percentage |
+----+----------+------------+--------------------+   +----------------------+
| 1  | 1        | 2019-08-01 | 2019-08-02         |   | 50.00                |
| 2  | 2        | 2019-08-02 | 2019-08-02         |   +----------------------+
| 3  | 1        | 2019-08-11 | 2019-08-12         |
| 4  | 3        | 2019-08-24 | 2019-08-24         |
| 5  | 3        | 2019-08-21 | 2019-08-22         |
| 6  | 2        | 2019-08-11 | 2019-08-13         |
| 7  | 4        | 2019-08-09 | 2019-08-09         |
+----+----------+------------+--------------------+
```

---

### Picture it

A delivery log, several orders per customer. You only care about each customer's **very first** order, and you want to know what share of those were wanted immediately.

The counting part you can already do. The new part is isolating one specific row per customer, and that pattern has a name, **greatest n per group**, because it is the same whether you want the first, the last, the largest or the top three. It is the most frequently reused shape in all of SQL after the join, so it is worth learning properly here rather than as a trick.

---

### How to think about it

The wrong instinct is to select the customer and the minimum date together and expect the rest of the row to follow:

```sql
SELECT customer_id, MIN(order_date), customer_pref_delivery_date  -- wrong
FROM Delivery GROUP BY customer_id;
```

`MIN(order_date)` is correct, but `customer_pref_delivery_date` is not aggregated and not grouped, so there is no defined answer for it: the group has several and the query has not said which. A strict engine rejects this outright. MySQL with `ONLY_FULL_GROUP_BY` disabled returns an arbitrary one, which is worse, because it looks like it worked. This is the same point as [Students and Examinations](../2-basic-joins/7-students-and-examinations.md), now causing a real bug: **an aggregate tells you the minimum value, not the row it came from.**

Three standard ways to get the row.

**1. Aggregate in a subquery, then match back.** Find each customer's first date, then rejoin to pick up the full row:

```sql
WHERE (customer_id, order_date) IN (
  SELECT customer_id, MIN(order_date) FROM Delivery GROUP BY customer_id
)
```

The pair comparison is the key bit. Matching on `order_date IN (...)` alone would let customer 1's first date match customer 2's row. A row is identified here by the **pair**, so the comparison is on the pair.

**2. A correlated subquery.** For each row, ask whether its date is that customer's minimum:

```sql
WHERE order_date = (SELECT MIN(order_date) FROM Delivery d2
                    WHERE d2.customer_id = d.customer_id)
```

Readable, and re-evaluated per row unless the optimiser rewrites it.

**3. A window function.** Number each customer's orders by date and keep number 1:

```sql
SELECT * FROM (
  SELECT *, ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY order_date) AS rn
  FROM Delivery
) t WHERE rn = 1;
```

This is the general answer. `PARTITION BY` restarts the numbering per customer, `ORDER BY` decides what first means, and changing `= 1` to `<= 3` gives you the top three with no other edit. It also reads the table once. Learn this one; the other two are what you write when the engine has no window functions.

With the first orders isolated, the percentage is conditional aggregation exactly as in [Queries Quality and Percentage](../3-aggregate-functions/5-queries-quality-and-percentage.md):

```sql
ROUND(AVG(order_date = customer_pref_delivery_date) * 100, 2)
```

**One thing to check before trusting any of this:** can a customer have two orders on their earliest date? If so, methods 1 and 2 return both and the percentage is computed over too many rows, while `ROW_NUMBER` picks exactly one. The problem guarantees it cannot happen here. In real data it usually can, and that guarantee is the thing to verify rather than assume.

---

### Walking through the example

Each customer's earliest order:

| customer | orders | first | order date | preferred | immediate? |
|---|---|---|---|---|---|
| 1 | 08-01, 08-11 | 08-01 | 2019-08-01 | 2019-08-02 | no |
| 2 | 08-02, 08-11 | 08-02 | 2019-08-02 | 2019-08-02 | **yes** |
| 3 | 08-24, 08-21 | **08-21** | 2019-08-21 | 2019-08-22 | no |
| 4 | 08-09 | 08-09 | 2019-08-09 | 2019-08-09 | **yes** |

Two of four are immediate: `50.00`.

Customer 3 is the row the example is built around. Their two orders are delivery 4 (08-24) and delivery 5 (08-21), and the **later date has the smaller id**. Anyone who reached for `MIN(delivery_id)` instead of `MIN(order_date)` picks delivery 4 and gets the wrong answer. First means first by the column the question names, and ids are not a reliable proxy for time.

---

### The query

```sql
SELECT ROUND(AVG(order_date = customer_pref_delivery_date) * 100, 2)
         AS immediate_percentage
FROM Delivery
WHERE (customer_id, order_date) IN (
  SELECT customer_id, MIN(order_date)
  FROM Delivery
  GROUP BY customer_id
);
```

The window function version, which is the one to reach for in practice:

```sql
SELECT ROUND(AVG(order_date = customer_pref_delivery_date) * 100, 2)
         AS immediate_percentage
FROM (
  SELECT order_date, customer_pref_delivery_date,
         ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY order_date) AS rn
  FROM Delivery
) t
WHERE rn = 1;
```

---

### What the database actually does

The subquery version reads `Delivery` **twice**: once to compute the per-customer minimums, once to match rows against them. The window version reads it **once**, sorting by `(customer_id, order_date)` and walking through, assigning numbers and resetting at each customer boundary.

That difference is why window functions won. Before them, the only way to compare a row against its group was to compute the group separately and join back, which meant reading the data twice and writing a query whose shape hid what it was doing. A window function computes a value **per row, using a window of related rows, without collapsing them**, which is precisely what this problem needs.

Worth knowing the near neighbours, since they differ in ties:

- `ROW_NUMBER()` always gives 1, 2, 3, even for equal values; which tied row gets 1 is arbitrary.
- `RANK()` gives 1, 1, 3: ties share a rank and the next one skips.
- `DENSE_RANK()` gives 1, 1, 2: ties share and nothing is skipped.

If this problem's data did allow two orders on the same first date, `ROW_NUMBER` would pick one and `RANK` would keep both, and which you want is a decision about the question rather than about SQL.

An index on `(customer_id, order_date)` makes all of this much faster, because the rows arrive already grouped and ordered and the sort disappears.

---

### Remember this

An aggregate gives you a value, not the row it came from, so getting the whole first row needs more than `MIN`. `ROW_NUMBER() OVER (PARTITION BY key ORDER BY what_makes_it_first)` and keeping row 1 is the general pattern, reads the data once, and extends to the top n unchanged. First means first by the column the question names, which is rarely the id.
