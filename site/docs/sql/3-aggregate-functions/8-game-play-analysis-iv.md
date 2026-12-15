---
id: 8-game-play-analysis-iv
title: "550. Game Play Analysis IV"
description: "Day one retention, where the numerator and the denominator come from different sets"
sidebar_position: 8
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Aggregate Functions</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Retention</span>

**Background:** [dates and times](../0-essentials/5-dates-and-times.md) · [SQL join types](../../dbms-essential/5-sql-join-types.md) · [CTEs vs subqueries](../../dbms-additional/25-cte-vs-subquery.md)

> **Problem Statement:** `Activity` has `player_id`, `device_id`, `event_date` and `games_played`, keyed on `(player_id, event_date)`. Report the **fraction of players who logged in again on the day immediately after the day they first logged in**, rounded to 2 decimal places.

```text
Input:                                        Output:
+-----------+-----------+------------+------+ +-----------+
| player_id | device_id | event_date | games| | fraction  |
+-----------+-----------+------------+------+ +-----------+
| 1         | 2         | 2016-03-01 | 5    | | 0.33      |
| 1         | 2         | 2016-03-02 | 6    | +-----------+
| 2         | 3         | 2017-06-25 | 1    |
| 3         | 1         | 2016-03-02 | 0    |
| 3         | 4         | 2018-07-03 | 5    |
+-----------+-----------+------------+------+
```

---

### Picture it

This is **day one retention**, one of the numbers every product team watches. Of everyone who showed up for the first time, what share came back the very next day?

The shape to get right is that the numerator and denominator are counted over **different sets**. The denominator is every player who ever logged in. The numerator is the subset who returned the day after their own first day. A player who never came back still counts in the denominator, which is the entire point of a retention metric: dividing returners by returners would always give 1.

---

### How to think about it

**Each player's first day.** Straightforward, and it is per player rather than global:

```sql
SELECT player_id, MIN(event_date) AS first_day
FROM Activity GROUP BY player_id
```

Note that "the day after the day they first logged in" is relative to **each player's own** first day. Player 1 starts in March 2016 and player 2 in June 2017; there is no shared calendar here. A common wrong turn is to compute one global earliest date and measure everyone against it.

**Did they come back the next day?** Look for a row at `first_day + 1`:

```sql
JOIN Activity a ON a.player_id = f.player_id
               AND a.event_date = f.first_day + INTERVAL 1 DAY
```

The date arithmetic point from [Rising Temperature](../2-basic-joins/4-rising-temperature.md) applies: use real interval arithmetic rather than adding 1 to a date as a number, so month ends behave.

**The division.** Count the players who matched, over all players:

```sql
ROUND(COUNT(a.player_id) / COUNT(*), 2)
```

with the first-day set on the left of a `LEFT JOIN`, so every player survives. Then `COUNT(a.player_id)` counts only the matched ones, because `COUNT(column)` skips nulls, while `COUNT(*)` counts every player. That is the [Students and Examinations](../2-basic-joins/7-students-and-examinations.md) distinction doing real work: **the same `LEFT JOIN` supplies both the numerator and the denominator**, and the two counting functions pick out each.

The equivalent form, if you prefer the division explicit:

```sql
ROUND(COUNT(DISTINCT a.player_id) * 1.0 / (SELECT COUNT(DISTINCT player_id) FROM Activity), 2)
```

which is the scalar subquery from [Percentage of Users Attended a Contest](../3-aggregate-functions/4-percentage-of-users-attended-a-contest.md). Both are fine. The `LEFT JOIN` version is one pass and does not repeat the definition of the population in two places, which is the better habit: when a numerator and denominator are defined separately, they can drift apart when somebody edits one of them.

---

### Walking through the example

| player | all days | first day | next day | logged in then? |
|---|---|---|---|---|
| 1 | 03-01, 03-02 | 2016-03-01 | 2016-03-02 | **yes** |
| 2 | 06-25 | 2017-06-25 | 2017-06-26 | no |
| 3 | 2016-03-02, 2018-07-03 | 2016-03-02 | 2016-03-03 | no |

One of three returned, so `1/3 = 0.333...`, rounded to `0.33`.

Player 3 is the instructive one. They logged in twice, so they are a returning player in the ordinary sense, but their second visit was **over two years later**. Day one retention asks about the very next day and nothing else, so player 3 does not count. Any solution that checks merely whether a player has more than one row gets `0.67` and is wrong.

Player 3 also used a different `device_id` on each visit. The question says nothing about devices, so the column is there purely as a distractor, which is worth noticing: not every column in a schema is part of the answer.

---

### The query

```sql
SELECT ROUND(COUNT(a.player_id) / COUNT(*), 2) AS fraction
FROM (
  SELECT player_id, MIN(event_date) AS first_day
  FROM Activity
  GROUP BY player_id
) f
LEFT JOIN Activity a
  ON a.player_id = f.player_id
 AND a.event_date = f.first_day + INTERVAL 1 DAY;
```

---

### What the database actually does

Aggregate to one row per player, then outer join back to the full table on an exact date, then two counts.

`Activity` is keyed on `(player_id, event_date)`, so a player has at most one row per day and the join matches at most once. That is why `COUNT(a.player_id)` is safe without a `DISTINCT`. Without that key, a player with two rows on the return day would be counted twice and the fraction could exceed 1, which is the sort of impossible output that tells you a join multiplied. **Reading the primary key before counting over a join** keeps coming up because it keeps being the thing that breaks.

The join condition is an equality on `(player_id, date)`, which is exactly the primary key, so with that index the engine seeks straight to the row: one index lookup per player, no scan.

This generalises directly. Day seven retention is `+ INTERVAL 7 DAY`. Retention within the first week is a `BETWEEN` instead of an equality. A retention curve is one row per offset, which you get by joining against a list of offsets rather than a single one. The structure, first event per user and then a conditional count of what followed, is the same every time, which is why this problem is worth more than its answer.

---

### Remember this

For a retention or conversion rate, the denominator is the whole population and the numerator is the subset that did the thing, so a `LEFT JOIN` from the population plus `COUNT(column)` over `COUNT(*)` gives both from one pass. Measure the follow-up against **each** user's own first event, not a global one. Check the primary key before counting over a join, or a duplicate can push a fraction above 1.
