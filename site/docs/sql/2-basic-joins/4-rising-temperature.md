---
id: 4-rising-temperature
title: "197. Rising Temperature"
description: "Joining a table to itself to compare neighbouring rows, and why the date is not just minus one"
sidebar_position: 4
sidebar_class_name: sidebar-easy
---

<span className="badge badge--success margin-bottom--md">Easy</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Basic Joins</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Self join</span>

**Background:** [SQL join types](../../dbms-essential/5-sql-join-types.md) · [ROW_NUMBER vs RANK vs DENSE_RANK](../../dbms-additional/23-rank-vs-dense-rank-vs-row-number.md) · [how indexes work](../../dbms-essential/17-database-indexes-internal-data-structures.md)

> **Problem Statement:** `Weather` has `id`, `recordDate` and `temperature`, one row per date. Find the `id` of all dates where the temperature was **higher than the previous day**.

```text
Input:                                 Output:
+----+------------+-------------+      +----+
| id | recordDate | temperature |      | id |
+----+------------+-------------+      +----+
| 1  | 2015-01-01 | 10          |      | 2  |
| 2  | 2015-01-02 | 25          |      | 4  |
| 3  | 2015-01-03 | 20          |      +----+
| 4  | 2015-01-04 | 30          |
+----+------------+-------------+
```

---

### Picture it

A weather diary, one line a day. To answer "was today warmer than yesterday?" you need to see two lines at once, and SQL only ever hands you one row at a time.

So you put the diary next to a **copy of itself**, slid down by one day. Now each line of the original sits beside the previous day's line, and the comparison is back inside a single row, which is something you already know how to do.

---

### How to think about it

A **self join** is a join where both sides are the same table. There is nothing special about it except that the aliases stop being a convenience and become necessary: without `today` and `yesterday`, there is no way to say which copy you mean.

The join condition is the whole problem. These rows are not related by a shared id, they are related by **being one day apart**, so the condition is arithmetic on the dates:

```sql
FROM Weather today
JOIN Weather yesterday
  ON today.recordDate = yesterday.recordDate + INTERVAL 1 DAY
```

Then keep the rows where today is warmer.

Two things about the condition deserve attention.

**Do not subtract the ids.** The ids look sequential in the example and the temptation is `today.id = yesterday.id + 1`. The question says nothing about ids being in date order, and they are not guaranteed to be. The relationship you were given is about dates, so the condition has to be about dates.

**Do not subtract the dates numerically either.** `today.recordDate - yesterday.recordDate = 1` works in some engines and misbehaves in others, and it falls apart across month and year boundaries, where 1 March minus 28 February is not obviously 1 to a system treating dates as numbers. Date arithmetic is what `INTERVAL` and `DATEDIFF` are for, and they handle month lengths, leap years and the rest:

```sql
ON DATEDIFF(today.recordDate, yesterday.recordDate) = 1   -- MySQL
ON today.recordDate = yesterday.recordDate + 1            -- PostgreSQL, date + integer is days
```

Note that an inner join is correct here. The first day has no previous day, so it should not be in the answer, and an inner join drops it without being asked to.

---

### Walking through the example

| today | temp | yesterday exists? | yesterday's temp | warmer? |
|---|---|---|---|---|
| 01-01 | 10 | no | | dropped by the join |
| 01-02 | 25 | yes, 01-01 | 10 | **yes**, id 2 |
| 01-03 | 20 | yes, 01-02 | 25 | no |
| 01-04 | 30 | yes, 01-03 | 20 | **yes**, id 4 |

Ids 2 and 4.

---

### The query

```sql
SELECT today.id
FROM Weather today
JOIN Weather yesterday
  ON today.recordDate = yesterday.recordDate + INTERVAL 1 DAY
WHERE today.temperature > yesterday.temperature;
```

---

### What the database actually does

It reads `Weather` twice, as two independent inputs, and joins them. The table is not literally duplicated on disk; the engine just opens two cursors over the same data, and the buffer cache means the second read mostly hits pages already in memory.

The join condition is the interesting part for performance. Written as above, `today.recordDate = yesterday.recordDate + INTERVAL 1 DAY`, one side is a bare column and the other is an expression, so an index on `recordDate` **can** be used: the engine computes the expression for each `yesterday` row and seeks into the index for the matching `today`. Written the other way around, with a function wrapped around `today.recordDate`, the index on the seek side becomes useless, which is the same non-sargability rule from [Invalid Tweets](../1-select/5-invalid-tweets.md) showing up in a join.

There is a better tool for this once you have met it. A **window function** can look at the previous row directly, without a second copy of the table:

```sql
SELECT id FROM (
  SELECT id, temperature,
         LAG(temperature) OVER (ORDER BY recordDate) AS prev_temp,
         LAG(recordDate)  OVER (ORDER BY recordDate) AS prev_date
  FROM Weather
) t
WHERE temperature > prev_temp
  AND recordDate = prev_date + INTERVAL 1 DAY;
```

`LAG` reaches back one row in a defined order, so the engine sorts once and walks the data a single time, rather than joining it to itself. It also needs the explicit date check, because `LAG` gives you the previous **row**, which is not the previous **day** when a date is missing from the diary. That is a real difference between the two solutions, and the self join handles the gap without being asked, while the window function has to be told.

Self joins remain the right tool when rows are related by something other than adjacency in an order, such as an employee pointing at their manager, which is the next problem of this kind you will meet.

---

### Remember this

To compare a row with another row of the same table, join the table to itself and alias both copies. Join on the relationship the question actually describes, which here is dates one apart, not ids one apart. Use real date arithmetic rather than numeric subtraction, and keep the function off the column you want the index to seek on.
