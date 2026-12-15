---
id: 3-movie-rating
title: "1341. Movie Rating"
description: "Two unrelated answers stacked with UNION ALL, and a tiebreak that is part of the sort"
sidebar_position: 3
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Subqueries</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">UNION ALL</span>

**Background:** [UNION, INTERSECT and EXCEPT](../0-essentials/4-set-operators.md) · [CTEs vs subqueries](../../dbms-additional/25-cte-vs-subquery.md) · [query execution order](../../dbms-essential/6-sql-query-execution-order.md)

> **Problem Statement:** `Movies` has `movie_id` and `title`. `Users` has `user_id` and `name`. `MovieRating` has `movie_id`, `user_id`, `rating` and `created_at`. Report two things in a single column called `results`:
> 1. the **name of the user who rated the most movies**; ties broken by the lexicographically smaller name
> 2. the **title of the movie with the highest average rating in February 2020**; ties broken by the lexicographically smaller title

```text
Output:
+--------------+
| results      |
+--------------+
| Daniel       |   <- the user with the most ratings
| Frozen 2     |   <- the best average in Feb 2020
+--------------+
```

---

### Picture it

Two completely separate questions whose answers have to arrive in one column. They share tables and nothing else: no join relates them, and neither answer depends on the other.

So the shape is two independent queries stacked, and the thing worth learning is how `ORDER BY` and `LIMIT` interact with that stacking, because it is not what you would guess.

---

### How to think about it

**Each half on its own.** The first is a count per user, largest first:

```sql
SELECT u.name AS results
FROM MovieRating r JOIN Users u ON u.user_id = r.user_id
GROUP BY u.user_id, u.name
ORDER BY COUNT(*) DESC, u.name
LIMIT 1
```

The second is an average per movie, restricted to February 2020:

```sql
SELECT m.title AS results
FROM MovieRating r JOIN Movies m ON m.movie_id = r.movie_id
WHERE r.created_at >= '2020-02-01' AND r.created_at < '2020-03-01'
GROUP BY m.movie_id, m.title
ORDER BY AVG(r.rating) DESC, m.title
LIMIT 1
```

**The tiebreak is part of the sort.** `ORDER BY COUNT(*) DESC, u.name` sorts by count descending and uses the name only among equal counts. Ascending, because "lexicographically smaller" wins. This is the pattern from [Percentage of Users Attended a Contest](../3-aggregate-functions/4-percentage-of-users-attended-a-contest.md), and here it is required rather than tidy: without it, which of two tied users you get is undefined, and the grader expects a specific one.

**The date filter is a half-open range.** `>= '2020-02-01' AND < '2020-03-01'` covers February regardless of whether `created_at` is a `DATE` or a `DATETIME`, and regardless of how many days February has. Compare `BETWEEN '2020-02-01' AND '2020-02-29'`, which needs you to know 2020 was a leap year and still truncates a `DATETIME` at midnight on the 29th. The half-open form from [User Activity for the Past 30 Days I](../4-sorting-and-grouping/2-user-activity-for-the-past-30-days-i.md) knows neither fact and is right anyway.

**Combining them.** `UNION ALL`, not `UNION`: the two answers are unrelated, and if a user and a movie happened to share a name, `UNION` would deduplicate and return one row instead of two. That is a real possibility and a silent wrong answer.

**The part that catches people.** Each branch needs its own `ORDER BY` and `LIMIT`, but a trailing `ORDER BY` in a compound statement applies to **the whole result**, not the last branch. So this is wrong:

```sql
SELECT ... UNION ALL SELECT ... ORDER BY x LIMIT 1   -- one row total, not one per branch
```

The fix is to parenthesise each branch, which most engines require anyway:

```sql
(SELECT ... ORDER BY ... LIMIT 1)
UNION ALL
(SELECT ... ORDER BY ... LIMIT 1)
```

Now each `ORDER BY` and `LIMIT` is scoped to its own branch. Forgetting the brackets produces a syntax error in some engines and a single-row result in others, which is the worse outcome.

---

### Walking through it

**The user half.** Count each user's ratings, take the largest. Daniel ties with another user on count in LeetCode's data, and `Daniel` sorts before the other name, so the tiebreak is doing real work rather than sitting there decoratively.

**The movie half.** Of the ratings created in February 2020, group by movie and average. Note the average is over **February's ratings only**: a movie rated brilliantly in January and poorly in February is judged on February. Filtering before grouping is what arranges this, and it is why the `WHERE` rather than a `HAVING` is correct here, since the condition is on individual rows rather than on an aggregate.

A movie with a single five-star February rating beats one with fifty ratings averaging 4.9. That is what "highest average" means, and it is worth noticing because real ranking systems add a minimum-ratings threshold (a `HAVING COUNT(*) >= n`) precisely to avoid it. The question does not ask for one.

---

### The query

```sql
(SELECT u.name AS results
 FROM MovieRating r
 JOIN Users u ON u.user_id = r.user_id
 GROUP BY u.user_id, u.name
 ORDER BY COUNT(*) DESC, u.name
 LIMIT 1)

UNION ALL

(SELECT m.title AS results
 FROM MovieRating r
 JOIN Movies m ON m.movie_id = r.movie_id
 WHERE r.created_at >= '2020-02-01'
   AND r.created_at <  '2020-03-01'
 GROUP BY m.movie_id, m.title
 ORDER BY AVG(r.rating) DESC, m.title
 LIMIT 1);
```

---

### What the database actually does

Two independent plans, each a join, a group, a sort and a limit, concatenated.

`ORDER BY ... LIMIT 1` is worth a word, because it looks wasteful and usually is not. A naive reading says the engine sorts everything and throws away all but one row. In practice engines implement a **top-n sort**: keep a heap of the best n seen so far and discard the rest as they stream past, which is $O(n \log k)$ for a limit of k rather than $O(n \log n)$ for a full sort, and uses memory proportional to k rather than to the data. With `LIMIT 1` that is a single running maximum.

That optimisation is one reason to prefer `ORDER BY ... LIMIT 1` over computing a `MAX` in a subquery and matching back to it: it is one pass, and it makes the tiebreak expressible, which a `MAX` does not.

The output column name comes from the **first** branch, which is why the alias `results` is on the first `SELECT`. Putting it only on the second does nothing. This is the `UNION` column-naming rule from [Primary Department for Each Employee](../5-advanced-select-and-joins/2-primary-department-for-each-employee.md), now mattering because the grader checks the column name.

---

### Remember this

Unrelated answers that must share a column are two queries stacked with `UNION ALL`, each in brackets so its own `ORDER BY` and `LIMIT` apply to it rather than to the combined result. Express a tiebreak as a second `ORDER BY` key, since it cannot be expressed with `MAX`. The output's column names come from the first branch only.
