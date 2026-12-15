---
id: 5-find-followers-count
title: "1729. Find Followers Count"
description: "The simplest group and count, and why users with no followers are missing"
sidebar_position: 5
sidebar_class_name: sidebar-easy
---

<span className="badge badge--success margin-bottom--md">Easy</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Sorting and Grouping</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">GROUP BY</span>

**Background:** [WHERE vs HAVING](../../dbms-essential/4-where-vs-having.md) · [primary, unique and foreign keys](../../dbms-essential/2-primary-unique-foreign-key.md)

> **Problem Statement:** `Followers` has `user_id` and `follower_id`, keyed on both. For each user, return the **number of followers**. Order the result by `user_id` ascending.

```text
Input:                   Output:
+---------+-------------+ +---------+----------------+
| user_id | follower_id | | user_id | followers_count|
+---------+-------------+ +---------+----------------+
| 0       | 1           | | 0       | 1              |
| 1       | 0           | | 1       | 1              |
| 2       | 0           | | 2       | 2              |
| 2       | 1           | +---------+----------------+
+---------+-------------+
```

---

### Picture it

A follower list, one row per following relationship. Count the rows against each user.

This is as small as a `GROUP BY` gets. It is worth doing carefully anyway, because the one interesting thing about it is what the answer **leaves out**, and that is a property of grouping rather than of this problem.

---

### How to think about it

Group by the user being followed, count the rows, sort:

```sql
SELECT user_id, COUNT(*) AS followers_count
FROM Followers
GROUP BY user_id
ORDER BY user_id;
```

Three things to be sure of.

**Which column is grouped.** `user_id` is the person **being followed** and `follower_id` is the person doing the following. Grouping by `follower_id` instead answers "how many people does each user follow", which is a different and equally reasonable question. The table is symmetrical enough that getting this backwards produces a plausible answer rather than an error, so read the column names.

**No `DISTINCT` needed.** The key is `(user_id, follower_id)`, so the same person cannot follow the same user twice. `COUNT(*)` counts followers correctly. Third time this has been settled by reading the key.

**Nobody with zero followers appears.** A user followed by no one has no rows in this table, so there is no group for them. The output has three users because three users have at least one follower, not because there are three users in the system.

That is correct for this question, which asks for the number of followers "for each user" from this table's point of view. If you wanted every registered user including the unfollowed ones, you would need a `Users` table and the `LEFT JOIN` from [Students and Examinations](../2-basic-joins/7-students-and-examinations.md), and the unfollowed would come out at 0. The principle, worth stating once more because it decides the shape of so many queries:

> A `GROUP BY` can only produce groups the data already contains. Zero is not something counting can discover; it has to come from a row that already exists.

Notice the asymmetry with `user_id = 0` in the data. That is a real user with id zero, not a missing value, and it appears in the output with one follower. A `0` in an id column is a useful reminder that `0` and `NULL` and absent are three different things.

---

### Walking through the example

| user | followed by | count |
|---|---|---|
| 0 | 1 | 1 |
| 1 | 0 | 1 |
| 2 | 0, 1 | 2 |

Users 0 and 1 follow each other, which is why each has one follower. User 2 is followed by both and follows nobody, so they have the largest count and do not appear in the `follower_id` column at all as a follower.

---

### The query

```sql
SELECT user_id, COUNT(*) AS followers_count
FROM Followers
GROUP BY user_id
ORDER BY user_id;
```

---

### What the database actually does

Group and count, then sort.

The primary key `(user_id, follower_id)` gives this query everything it needs. A composite key is an index on its columns **left to right**, so the index is ordered by `user_id` first. The engine can walk it in order, emitting a count each time `user_id` changes, which means:

- no hash table, because the rows arrive grouped already;
- no sort for the `ORDER BY`, because they arrive in `user_id` order too;
- no reading of the table itself, because both columns the query needs are in the index.

That last one is a **covering index**: an index containing every column a query touches, so the engine never has to go back to the table rows. It is one of the biggest wins available in query tuning, and here it comes free from the primary key being declared in a sensible order.

Declared the other way round, as `(follower_id, user_id)`, the same query would need a sort and a hash aggregate, because the index order would be useless to it. The columns are the same; the order is the design decision. This is the practical reason to think about **which column leads** a composite key: the leading column is the one the index can group, sort and range-scan on.

---

### Remember this

Group by the column the question counts against, and read the column names, because followers and following are the same table viewed from two ends. A `GROUP BY` cannot produce a zero for something absent from the data. A composite key is an index on its columns left to right, so when that order matches the query, the grouping, the sort and the column fetch all come for nothing.
