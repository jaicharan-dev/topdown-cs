---
id: 5-friend-requests-ii-who-has-the-most-friends
title: "602. Friend Requests II: Who Has the Most Friends"
description: "A symmetric relationship stored once, counted from both ends with UNION ALL"
sidebar_position: 5
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Subqueries</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">UNION ALL</span>

**Background:** [UNION, INTERSECT and EXCEPT](../0-essentials/4-set-operators.md) · [CTEs vs subqueries](../../dbms-additional/25-cte-vs-subquery.md) · [normalization](../../dbms-essential/7-normalization-concept-and-purpose.md)

> **Problem Statement:** `RequestAccepted` has `requester_id`, `accepter_id` and `accept_date`, keyed on the first two. Find the person with the **most friends** and how many they have. It is guaranteed that exactly one person has the most.

```text
Input:                                      Output:
+--------------+-------------+-------------+ +----+-----+
| requester_id | accepter_id | accept_date | | id | num |
+--------------+-------------+-------------+ +----+-----+
| 1            | 2           | 2016-06-03  | | 3  | 3   |
| 1            | 3           | 2016-06-08  | +----+-----+
| 2            | 3           | 2016-06-08  |
| 3            | 4           | 2016-06-09  |
+--------------+-------------+-------------+
```

---

### Picture it

Friendship is **symmetric**: if 1 and 2 are friends, each has the other. The table records it once, from the point of view of whoever sent the request.

So a person's friends are not in one column. They are the rows where that person requested, **plus** the rows where that person accepted. Counting one column alone gives half an answer, and it gives a plausible one, which is the danger.

---

### How to think about it

The key move is to turn each row into **two** facts, so each friendship is counted once for each participant:

```sql
SELECT requester_id AS id FROM RequestAccepted
UNION ALL
SELECT accepter_id FROM RequestAccepted
```

Each friendship contributes one row for each of the two people. Then it is an ordinary count per id.

**`UNION ALL`, firmly.** `UNION` would remove duplicate rows, and the duplicates here are the data: person 3 appearing three times is the thing being counted. A `UNION` collapses them to one and every count becomes 1. This is the clearest case so far of the two operators giving different answers rather than differing only in cost.

That it works relies on a person never being able to friend the same person twice. The key `(requester_id, accepter_id)` guarantees a given ordered pair appears once. Strictly, it does not stop both `(1, 2)` and `(2, 1)` existing, which would make 1 and 2 friends twice and inflate both counts. The data does not contain such a pair and the problem intends it not to. In a real schema you would enforce it with a check constraint storing the pair in sorted order, which is the standard way to make a symmetric relationship storable exactly once.

Then the largest count:

```sql
GROUP BY id ORDER BY COUNT(*) DESC LIMIT 1
```

The guarantee that exactly one person has the most is what makes `LIMIT 1` safe. **Without it this would be wrong**, because two people tied at the top would give you one arbitrary row of the two. The general fix for a tie is not `LIMIT` but a rank:

```sql
WITH counts AS (...),
     ranked AS (SELECT id, num, RANK() OVER (ORDER BY num DESC) AS rk FROM counts)
SELECT id, num FROM ranked WHERE rk = 1;
```

`RANK` keeps every row tied for first, which is the `ROW_NUMBER` against `RANK` distinction from [Product Sales Analysis III](../4-sorting-and-grouping/3-product-sales-analysis-iii.md). Knowing when a problem's guarantee is carrying your solution is worth as much as the solution: this one leans on it entirely.

---

### Walking through the example

Unfolding the four rows into eight:

```text
requesters: 1, 1, 2, 3
accepters:  2, 3, 3, 4
```

Counting:

| person | appears as requester | as accepter | friends |
|---|---|---|---|
| 1 | twice (with 2, with 3) | never | 2 |
| 2 | once (with 3) | once (with 1) | 2 |
| 3 | once (with 4) | twice (from 1, from 2) | **3** |
| 4 | never | once (from 3) | 1 |

Person 3 has three friends: 1, 2 and 4.

Person 3 is the right test case because their friendships are split across both columns, two as accepter and one as requester. Counting `requester_id` alone makes person 1 the winner with 2; counting `accepter_id` alone makes person 3 the winner with 2, the right person for the wrong reason and with the wrong number. Only counting both gives 3.

---

### The query

```sql
SELECT id, COUNT(*) AS num
FROM (
  SELECT requester_id AS id FROM RequestAccepted
  UNION ALL
  SELECT accepter_id FROM RequestAccepted
) t
GROUP BY id
ORDER BY num DESC
LIMIT 1;
```

---

### What the database actually does

Two scans of `RequestAccepted`, concatenated, then a hash aggregate by id and a top-1 sort.

Two scans is the honest cost of unfolding a symmetric relation. The alternative, a `UNION ALL` replaced by a join against a tiny two-row list, is not simpler. Some engines can read the table once and emit both projections, but you should not count on it.

The top-1 sort is the heap from [Movie Rating](../6-subqueries/3-movie-rating.md): keep the best seen so far, discard the rest, one pass over the groups.

The wider point is about **data modelling**, and it is why this problem is worth doing. A symmetric relationship can be stored two ways:

- **Once**, as here, which halves the storage and makes every query unfold it.
- **Twice**, inserting both `(1, 2)` and `(2, 1)`, which doubles the storage and makes every query a plain `GROUP BY requester_id`.

Social graphs at scale generally store it twice, because reads vastly outnumber writes and the unfolding would otherwise happen on every single query. That is a deliberate denormalisation: accept redundancy, and accept the obligation to keep both rows in step, in exchange for simpler and faster reads. The query you write is downstream of a decision somebody made about the schema, and recognising which decision you are living with is most of what reading an unfamiliar database consists of.

---

### Remember this

A symmetric relationship stored once has to be unfolded with `UNION ALL` before counting, and `UNION` would be wrong rather than merely slower, because the duplicates are the data. `ORDER BY ... LIMIT 1` picks an arbitrary winner among ties, so it is only correct when the problem guarantees there are none; `RANK() = 1` is the general form.
