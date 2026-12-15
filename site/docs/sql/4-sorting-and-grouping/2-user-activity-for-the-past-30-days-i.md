---
id: 2-user-activity-for-the-past-30-days-i
title: "1141. User Activity for the Past 30 Days I"
description: "A 30 day window counted inclusively, and the reason days with no activity are absent"
sidebar_position: 2
sidebar_class_name: sidebar-easy
---

<span className="badge badge--success margin-bottom--md">Easy</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Sorting and Grouping</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Date ranges</span>

**Background:** [dates and times](../0-essentials/5-dates-and-times.md) · [WHERE vs HAVING](../../dbms-essential/4-where-vs-having.md) · [how indexes work](../../dbms-essential/17-database-indexes-internal-data-structures.md)

> **Problem Statement:** `Activity` has `user_id`, `session_id`, `activity_date` and `activity_type`. Find the **daily active user count** for the 30 day period **ending 2019-07-27 inclusively**. A user is active on a day if they made at least one activity that day. Do not report days with zero active users.

```text
Input:                                             Output:
+---------+------------+---------------+---------+ +------------+--------------+
| user_id | session_id | activity_date | type    | | day        | active_users |
+---------+------------+---------------+---------+ +------------+--------------+
| 1       | 1          | 2019-07-20    | open    | | 2019-07-20 | 2            |
| 1       | 1          | 2019-07-20    | scroll  | | 2019-07-21 | 2            |
| 1       | 1          | 2019-07-20    | end     | +------------+--------------+
| 2       | 4          | 2019-07-20    | open    |
| 2       | 4          | 2019-07-21    | send    |
| 3       | 2          | 2019-07-21    | open    |
| 4       | 3          | 2019-06-25    | open    |
+---------+------------+---------------+---------+
```

---

### Picture it

A usage log where one visit leaves several rows, one per thing the person did. You want a daily headcount of **people**, not of actions, over a fixed month-long window.

Two things decide whether the query is right: getting the window boundaries exactly right, and counting people rather than rows.

---

### How to think about it

**The window.** Thirty days ending on 2019-07-27 **inclusively** means 2019-07-27 is day 30, so day 1 is 29 days earlier, 2019-06-28. Not 30 earlier.

```text
2019-06-28 ... 2019-07-27
```

Counting both endpoints is the classic off-by-one, and the check is simple: a window of n days ending on d starts at `d - (n - 1)`. Written out:

```sql
WHERE activity_date BETWEEN '2019-06-28' AND '2019-07-27'
```

or equivalently, and this is the form that survives somebody changing the number:

```sql
WHERE activity_date > '2019-07-27' - INTERVAL 30 DAY
  AND activity_date <= '2019-07-27'
```

Note the strict `>` paired with the inclusive `<=`. That is a **half-open interval**, and it is worth preferring as a habit, because it has no off-by-one to get wrong and because consecutive windows tile without overlapping or leaving a gap. It is also the shape that works correctly when the column is a `DATETIME` rather than a `DATE`: `BETWEEN '2019-06-28' AND '2019-07-27'` silently excludes everything after midnight on the final day, because `'2019-07-27'` means `'2019-07-27 00:00:00'`. That bug loses a day of data and is almost invisible in a report.

**Counting people, not rows.** User 1 has three rows on 2019-07-20, all from one session. A plain `COUNT(*)` would call that three active users. The question defines a user as active if they made **at least one** activity, so each person counts once:

```sql
COUNT(DISTINCT user_id)
```

Same decision as the previous problem, arrived at from the wording rather than from the key.

**Why no zero days.** A day with no activity has no rows, so it forms no group and never appears. The question says not to report those, so nothing is needed. Had it asked for every day including the empty ones, no `GROUP BY` could produce them, and you would need a calendar table and the `CROSS JOIN` from [Students and Examinations](../2-basic-joins/7-students-and-examinations.md). Worth noticing the symmetry: **a `GROUP BY` can only produce groups the data already contains.**

---

### Walking through the example

| date | in the window? | rows | distinct users |
|---|---|---|---|
| 2019-06-25 | no, before 06-28 | 1 | excluded |
| 2019-07-20 | yes | 4 | users 1 and 2, so **2** |
| 2019-07-21 | yes | 2 | users 2 and 3, so **2** |

2019-07-20 is the row that tests the counting. It has four rows but only two people: user 1 left three of them in a single session. A `COUNT(*)` reports 4, a `COUNT(session_id)` reports 4, and only `COUNT(DISTINCT user_id)` reports 2.

The June row is there to catch a window that is too wide. 2019-06-25 misses the start by three days, so a query returning a June row has the boundary arithmetic wrong, most likely by subtracting 30 instead of 29.

---

### The query

```sql
SELECT activity_date AS day,
       COUNT(DISTINCT user_id) AS active_users
FROM Activity
WHERE activity_date > '2019-07-27' - INTERVAL 30 DAY
  AND activity_date <= '2019-07-27'
GROUP BY activity_date;
```

---

### What the database actually does

Filter to the window, then group by date and count distinct users per group.

The `WHERE` here is the one that can genuinely use an index, and it is worth seeing why after so many that could not. `activity_date` is compared directly to constants, with no function wrapped around it, so an index on `activity_date` lets the engine **seek to the start of the range and scan forward**, touching only the thirty days rather than all of history. That is the payoff for keeping the column bare, and the contrast with [Monthly Transactions I](../3-aggregate-functions/6-monthly-transactions-i.md), where `DATE_FORMAT(trans_date, ...)` made the same kind of index useless, is the clearest illustration of sargability there is.

Written the other way, the index is lost:

```sql
WHERE DATEDIFF('2019-07-27', activity_date) < 30    -- no index, computes per row
```

Both forms are correct. Only one of them can be answered without reading the whole table, and on a log table that difference is everything.

The ordering of a range index also means the rows arrive sorted by date, so the `GROUP BY activity_date` needs no sort of its own: the engine walks the range and emits a group each time the date changes. The `COUNT(DISTINCT user_id)` still needs a set per day, but one day's users is a small set.

---

### Remember this

A window of n days ending on d starts at `d - (n - 1)`, and a half-open interval (`>` start, `<=` end) avoids both the off-by-one and the midnight bug that `BETWEEN` has against a `DATETIME`. Count people with `COUNT(DISTINCT user_id)` when one person can leave many rows. Keep functions off a date column in `WHERE` so the range can be answered from an index.
