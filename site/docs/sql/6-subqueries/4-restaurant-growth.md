---
id: 4-restaurant-growth
title: "1321. Restaurant Growth"
description: "A seven day moving average, where the first six days must not be reported"
sidebar_position: 4
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Subqueries</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Moving average</span>

**Background:** [LAG, LEAD and frames](../0-essentials/3-lag-lead-and-frames.md) · [dates and times](../0-essentials/5-dates-and-times.md) · [CTEs vs subqueries](../../dbms-additional/25-cte-vs-subquery.md)

> **Problem Statement:** `Customer` has `customer_id`, `name`, `visited_on` and `amount`. Compute the **moving average** of the restaurant's takings over a **seven day window**, being the current day and the six before it. Report `visited_on`, the window's total `amount`, and `average_amount` rounded to 2 decimals, ordered by `visited_on`. The result starts from the **seventh day onward**.

```text
Input (abridged):             Output (abridged):
+-------------+--------+      +-------------+--------+----------------+
| visited_on  | amount |      | visited_on  | amount | average_amount |
+-------------+--------+      +-------------+--------+----------------+
| 2019-01-01  | 100    |      | 2019-01-07  | 860    | 122.86         |
| 2019-01-02  | 110    |      | 2019-01-08  | 840    | 120            |
| 2019-01-03  | 120    |      | 2019-01-09  | 840    | 120            |
| ...         | ...    |      | 2019-01-10  | 1000   | 142.86         |
| 2019-01-10  | 10     |      +-------------+--------+----------------+
+-------------+--------+
```

---

### Picture it

A till total per day, and the smoothed trend line a restaurant owner actually looks at. A single day is noisy (a wet Tuesday, a wedding party), so you average the last week. Each day's figure covers that day and the six before it, and the first six days of trading cannot have one, because there is no week behind them yet.

Two things make this harder than it looks: the data is **per customer, not per day**, and the first six days must be **absent** rather than present with a partial average.

---

### How to think about it

**Collapse to one row per day first.** Several customers visit on a date, so the raw table has several rows per day. A moving average over seven **days** must average seven daily totals, not seven rows. Getting this wrong is the main trap:

```sql
SELECT visited_on, SUM(amount) AS day_total
FROM Customer GROUP BY visited_on
```

Everything else operates on that. If you apply a window directly to the raw table, the window counts rows rather than days, and the answer is wrong in a way that looks plausible.

**Then the window.** A seven day window is the frame clause from [Last Person to Fit in the Bus](../5-advanced-select-and-joins/6-last-person-to-fit-in-the-bus.md), bounded on both sides:

```sql
SUM(day_total) OVER (ORDER BY visited_on ROWS BETWEEN 6 PRECEDING AND CURRENT ROW)
```

`6 PRECEDING AND CURRENT ROW` is seven rows. A frequent off-by-one is writing `7 PRECEDING`, which is eight.

**`ROWS` and not `RANGE`, with a caveat.** `ROWS` counts physical rows, so after the `GROUP BY` it counts days, which is what you want. But it counts **days present in the data**, so if the restaurant closed on a Sunday and that date has no row, the window would reach back seven *open* days rather than seven calendar days. The problem's data has no gaps. Real data would, and the robust form is a range on the date itself:

```sql
RANGE BETWEEN INTERVAL 6 DAY PRECEDING AND CURRENT ROW
```

which is defined in terms of dates rather than row positions. Worth knowing it exists; MySQL 8 supports it.

**Dropping the first six days.** The window function happily computes a partial average for day 1 through day 6, over however many rows exist. Those must not be reported. The filter is on the date, not on the window:

```sql
WHERE visited_on >= (SELECT MIN(visited_on) FROM Customer) + INTERVAL 6 DAY
```

The filter has to come **after** the window is computed, which means another level of nesting, because a `WHERE` runs before window functions are evaluated. That ordering is worth adding to the clause-order list from [Managers with at Least 5 Direct Reports](../2-basic-joins/8-managers-with-at-least-5-direct-reports.md):

```text
FROM -> WHERE -> GROUP BY -> HAVING -> window functions -> SELECT -> ORDER BY -> LIMIT
```

Window functions run **after** `HAVING` and **before** `ORDER BY`. That is why filtering on a window function's result always needs a subquery or a CTE, and why `WHERE rn = 1` in the greatest-n-per-group pattern was always one level out.

---

### Walking through the example

Day totals accumulate, and from 2019-01-07 the window is full:

```text
2019-01-07:  the totals for Jan 1..7  = 860,   860 / 7 = 122.857...  -> 122.86
2019-01-08:  the totals for Jan 2..8  = 840,   840 / 7 = 120.00
2019-01-09:  the totals for Jan 3..9  = 840,   840 / 7 = 120.00
2019-01-10:  the totals for Jan 4..10 = 1000, 1000 / 7 = 142.857... -> 142.86
```

The window **slides**: each day adds one at the front and drops one off the back. Jan 8 and Jan 9 coming out identical is a coincidence of this data rather than a bug.

Days 1 to 6 are computable and must not be printed. Any solution returning ten rows has skipped the filter.

---

### The query

```sql
SELECT visited_on, amount, ROUND(amount / 7, 2) AS average_amount
FROM (
  SELECT visited_on,
         SUM(day_total) OVER (ORDER BY visited_on
                              ROWS BETWEEN 6 PRECEDING AND CURRENT ROW) AS amount
  FROM (
    SELECT visited_on, SUM(amount) AS day_total
    FROM Customer
    GROUP BY visited_on
  ) d
) w
WHERE visited_on >= (SELECT MIN(visited_on) FROM Customer) + INTERVAL 6 DAY
ORDER BY visited_on;
```

Three levels, each doing one job: collapse to days, slide the window, trim the start. Written as CTEs it reads better and plans identically:

```sql
WITH daily AS (
  SELECT visited_on, SUM(amount) AS day_total FROM Customer GROUP BY visited_on
),
windowed AS (
  SELECT visited_on,
         SUM(day_total) OVER (ORDER BY visited_on
                              ROWS BETWEEN 6 PRECEDING AND CURRENT ROW) AS amount
  FROM daily
)
SELECT visited_on, amount, ROUND(amount / 7, 2) AS average_amount
FROM windowed
WHERE visited_on >= (SELECT MIN(visited_on) FROM Customer) + INTERVAL 6 DAY
ORDER BY visited_on;
```

Note the average divides by a literal 7 rather than by a count. Every reported window is full by construction, so the divisor is known. Using `AVG(...) OVER (...)` would also work and would divide by the rows actually in the frame, which for the trimmed output is likewise 7.

---

### What the database actually does

Group to one row per day, sort by date, then slide the window maintaining a running sum: add the new day, subtract the day falling off the back. That is $O(n)$ for the whole column, not $O(n \times 7)$, because a bounded sliding frame only needs the two endpoints as it advances.

The pre-window way to do this was a self join on a date range:

```sql
JOIN Customer c2 ON c2.visited_on BETWEEN c1.visited_on - INTERVAL 6 DAY AND c1.visited_on
```

which produces seven rows per day and then aggregates them, reading the data seven times over. On a year of data that is the difference between instant and noticeable; on a decade of minute-level data it is the difference between possible and not.

One practical note on the rounding: `ROUND(amount / 7, 2)` gives `120` rather than `120.00` for the exact cases, which is what the expected output shows. The grader accepts it because the value is numerically equal. If an output needed the trailing zeros as text, that is `FORMAT` or a cast to `DECIMAL(10,2)` rather than `ROUND`.

---

### Remember this

Collapse to the grain you are averaging over before applying the window, or the frame counts rows instead of days. `ROWS BETWEEN 6 PRECEDING AND CURRENT ROW` is seven rows, and it counts rows present rather than calendar days, so gaps in the data silently widen the window. Window functions are evaluated after `HAVING` and before `ORDER BY`, which is why filtering on one always needs an extra level.
