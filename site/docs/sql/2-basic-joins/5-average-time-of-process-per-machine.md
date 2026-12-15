---
id: 5-average-time-of-process-per-machine
title: "1661. Average Time of Process per Machine"
description: "Pairing a start row with its end row, and the two ways to turn tall data into wide"
sidebar_position: 5
sidebar_class_name: sidebar-easy
---

<span className="badge badge--success margin-bottom--md">Easy</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Basic Joins</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Self join</span>

**Background:** [dates and times](../0-essentials/5-dates-and-times.md) · [SQL join types](../../dbms-essential/5-sql-join-types.md) · [WHERE vs HAVING](../../dbms-essential/4-where-vs-having.md)

> **Problem Statement:** `Activity` has `machine_id`, `process_id`, `activity_type` (either `'start'` or `'end'`) and `timestamp`. Each process on each machine has exactly one start row and one end row. Find the **average time each machine takes to complete a process**, rounded to 3 decimal places.

```text
Input:                                              Output:
+------------+------------+---------------+-------+ +------------+-----------------+
| machine_id | process_id | activity_type | time  | | machine_id | processing_time |
+------------+------------+---------------+-------+ +------------+-----------------+
| 0          | 0          | start         | 0.712 | | 0          | 0.894           |
| 0          | 0          | end           | 1.520 | | 1          | 0.995           |
| 0          | 1          | start         | 3.140 | | 2          | 1.456           |
| 0          | 1          | end           | 4.120 | +-----------------+---------------+
| 1          | 0          | start         | 0.550 |
| 1          | 0          | end           | 1.550 |
| ...                                             |
+------------+------------+---------------+-------+
```

---

### Picture it

A machine log where starting a job and finishing it are two separate lines. A stopwatch reading is split across two rows, and you cannot subtract one row from another.

So you pair them up: for every start, find the end belonging to the same machine and the same process. Once start and end are on one row, the duration is a subtraction, and the rest is averaging.

This is the same move as [Rising Temperature](../2-basic-joins/4-rising-temperature.md), applied to a different relationship. There the pair was defined by dates one apart; here it is defined by **sharing an identity but differing in a label**.

---

### How to think about it

The data is in what is often called **tall** or long form: one row per event, with a column saying which kind of event it is. You want **wide** form: one row per process, with start and end side by side. Turning tall into wide is one of the most common things you will ever do in SQL, and there are two standard ways.

**The self join.** Two copies, one filtered to starts and one to ends, matched on the identity columns:

```sql
FROM Activity s
JOIN Activity e
  ON s.machine_id = e.machine_id
 AND s.process_id = e.process_id
 AND s.activity_type = 'start'
 AND e.activity_type = 'end'
```

Note the join is on **both** identity columns. Joining on `process_id` alone would match machine 0's process 1 against machine 1's process 1, producing durations that never happened. Whenever rows are identified by a pair of columns, the join condition needs both, and forgetting one produces a result that is wrong rather than empty, which is far harder to notice.

**Conditional aggregation.** Collapse each process to one row and let a `CASE` pick out each timestamp:

```sql
SELECT machine_id,
       ROUND(AVG(end_t - start_t), 3) AS processing_time
FROM (
  SELECT machine_id, process_id,
         MAX(CASE WHEN activity_type = 'start' THEN timestamp END) AS start_t,
         MAX(CASE WHEN activity_type = 'end'   THEN timestamp END) AS end_t
  FROM Activity
  GROUP BY machine_id, process_id
) p
GROUP BY machine_id;
```

The `CASE` returns the timestamp for the matching row and `NULL` for the other, and `MAX` ignores nulls, so it collects the one real value. It reads as a trick the first time and becomes routine the tenth, and it generalises to any number of labels where a self join would need a copy of the table per label.

There is also a third form worth knowing, because it is the shortest:

```sql
SELECT machine_id,
       ROUND(AVG(CASE WHEN activity_type = 'end' THEN timestamp ELSE -timestamp END) * 2, 3)
FROM Activity GROUP BY machine_id;
```

Each end adds its timestamp and each start subtracts its own, so the sum over a machine is the total duration. The average is then over twice as many rows as there are processes, hence the `* 2`. It is clever, it is correct, and it is the kind of thing to recognise in someone else's code rather than write in your own, because its correctness depends on every process having exactly one start and one end, which is an assumption the reader cannot see.

---

### Walking through the example

Machine 0 has two processes:

| process | start | end | duration |
|---|---|---|---|
| 0 | 0.712 | 1.520 | 0.808 |
| 1 | 3.140 | 4.120 | 0.980 |

Average: `(0.808 + 0.980) / 2 = 0.894`.

The average is **per process, not per row**. Four rows went into machine 0 and the divisor is 2, which is what the join arranges by collapsing each pair into one row before the averaging happens.

---

### The query

```sql
SELECT s.machine_id,
       ROUND(AVG(e.timestamp - s.timestamp), 3) AS processing_time
FROM Activity s
JOIN Activity e
  ON s.machine_id = e.machine_id
 AND s.process_id = e.process_id
 AND s.activity_type = 'start'
 AND e.activity_type = 'end'
GROUP BY s.machine_id;
```

---

### What the database actually does

Join the table to itself, compute a difference per matched pair, group by machine, average.

`ROUND(x, 3)` is doing more than tidying the display. Timestamps here are floating point, and floating point subtraction accumulates tiny errors, so an average that should be `0.894` can arrive as `0.8940000000000001`. Rounding at the end makes the answer match. This is a general property rather than a quirk of this problem: **binary floating point cannot represent most decimal fractions exactly**, which is why money is stored in `DECIMAL` or as integer cents rather than in a `FLOAT`.

Round at the end, not in the middle. Rounding each duration before averaging would throw away precision the average needs, and on a long enough list the two answers differ.

On performance, the self join benefits from an index on `(machine_id, process_id, activity_type)`, which lets the engine seek directly from each start row to its end row. Without one it is a hash join on the composite key, which is fine at this size.

The conditional aggregation version reads the table **once** instead of twice, which is its real advantage and the reason it tends to win on large tables. It is worth learning for that reason and not only as a curiosity.

---

### Remember this

To put two related rows side by side, either self join with each copy filtered to one kind of row, or group and use `MAX(CASE WHEN ... THEN ... END)` to pull each kind into its own column. When rows are identified by several columns, join on all of them, or you will silently pair rows that do not belong together. Round once at the end, because floating point subtraction leaves dust.
