---
id: 5-queries-quality-and-percentage
title: "1211. Queries Quality and Percentage"
description: "Two aggregates over one group, where one is an average of ratios and the other is not"
sidebar_position: 5
sidebar_class_name: sidebar-easy
---

<span className="badge badge--success margin-bottom--md">Easy</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Aggregate Functions</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Conditional aggregation</span>

**Background:** [WHERE vs HAVING](../../dbms-essential/4-where-vs-having.md)

> **Problem Statement:** `Queries` has `query_name`, `result`, `position` and `rating`. For each `query_name` report two numbers, both rounded to 2 decimals:
> - **quality**: the average of `rating / position`
> - **poor_query_percentage**: the percentage of queries with a `rating` **below 3**

```text
Input:                                        Output:
+-----------+-------------------+----+--------+ +-----------+---------+----------------+
| query_name| result            | pos| rating | | query_name| quality | poor_query_pct |
+-----------+-------------------+----+--------+ +-----------+---------+----------------+
| Dog       | Golden Retriever  | 1  | 5      | | Dog       | 2.50    | 33.33          |
| Dog       | German Shepherd   | 2  | 5      | | Cat       | 0.66    | 33.33          |
| Dog       | Mule              | 200| 1      | +-----------+---------+----------------+
| Cat       | Shirazi           | 5  | 2      |
| Cat       | Siamese           | 3  | 3      |
| Cat       | Sphynx            | 7  | 4      |
+-----------+-------------------+----+--------+
```

---

### Picture it

Search results with a rank and a star rating. A good search engine puts the good results near the top, so a result's value is its rating **discounted by how far down it sat**. Rating 5 at position 1 is excellent; rating 5 at position 200 is nearly worthless because nobody scrolled that far.

Two numbers come out of each query name, and the instructive part is that one of them really is an average of ratios while the other is a proportion. After [Average Selling Price](../3-aggregate-functions/2-average-selling-price.md) warned against averaging ratios, having a problem where averaging ratios is correct is the clearest way to see what the actual rule is.

---

### How to think about it

**Quality.** The question defines it precisely: the average of `rating / position`.

```sql
AVG(rating / position)
```

That looks like the mistake from Average Selling Price, and it is not, because here **the question defines the metric that way**. `rating / position` is a per-result score, each result counts once, and the average of those scores is what is being asked for. The earlier problem was different because an average price per unit is a property of units, and the rows stood for different numbers of units.

So the rule is not "never average a ratio". It is:

> Average the ratios when each ratio carries equal weight. Sum the parts and divide when the ratios stand for different sized things.

Here each search result is one result. There it was 100 units against 15.

**Poor query percentage.** The proportion of rows with `rating < 3`, as a percentage. This is the conditional aggregation from [Confirmation Rate](../2-basic-joins/9-confirmation-rate.md), scaled by 100:

```sql
AVG(CASE WHEN rating < 3 THEN 1 ELSE 0 END) * 100
```

or equivalently, counting and dividing:

```sql
SUM(CASE WHEN rating < 3 THEN 1 ELSE 0 END) * 100.0 / COUNT(*)
```

Both are one pass over the group. Keep the `ELSE 0`: without it, rows with rating 3 or more return `NULL` from the `CASE`, `AVG` skips them, and the denominator collapses to just the poor rows, making the answer 100 every time. That is a particularly nasty bug because it returns a plausible number rather than an error.

**"Below 3" is `< 3`.** Rating exactly 3 is not poor. The Cat group has one, and it is counted as good.

Both aggregates are computed over the **same group in one pass**, which is worth noticing. Two different questions about the same set of rows do not need two queries or two subqueries; a `GROUP BY` can carry as many aggregates as you want.

---

### Walking through the example

**Dog**, three results:

```text
5/1   = 5.000
5/2   = 2.500
1/200 = 0.005
quality = (5.000 + 2.500 + 0.005) / 3 = 7.505 / 3 = 2.5016...  ->  2.50
```

One of the three has rating below 3 (the Mule, at 1), so `1/3 = 33.33%`.

**Cat**, three results:

```text
2/5 = 0.4000
3/3 = 1.0000
4/7 = 0.5714
quality = (0.4 + 1.0 + 0.5714) / 3 = 1.9714 / 3 = 0.6571...  ->  0.66
```

One of the three has rating below 3 (Shirazi, at 2), so again `33.33%`. The Siamese at exactly 3 is **not** poor, which is the boundary the example is built to test.

The Mule is a good illustration of why the metric is shaped this way: a rating of 1 at position 200 contributes `0.005`, essentially nothing, so a bad result buried deep barely moves the quality score. That is the metric behaving as intended rather than a rounding artifact.

---

### The query

```sql
SELECT query_name,
       ROUND(AVG(rating / position), 2) AS quality,
       ROUND(AVG(CASE WHEN rating < 3 THEN 1 ELSE 0 END) * 100, 2)
         AS poor_query_percentage
FROM Queries
GROUP BY query_name;
```

If `query_name` can be null, LeetCode's test data includes such a row and expects it excluded, so a `WHERE query_name IS NOT NULL` is sometimes needed. A `GROUP BY` otherwise treats all the nulls as one group, which is its own thing worth knowing: **`GROUP BY` groups nulls together**, even though `NULL = NULL` is not true. Grouping uses a different notion of sameness from comparison, and this is the one place the two disagree.

---

### What the database actually does

One pass, one hash table keyed by `query_name`, each entry carrying several running totals at once: a sum and count for the quality average, and a sum and count for the percentage. Adding a second aggregate costs a few more bytes per group and no extra pass over the data.

That is the practical reason to prefer conditional aggregation over subqueries. The alternative shape:

```sql
SELECT query_name,
  (SELECT AVG(rating/position) FROM Queries q2 WHERE q2.query_name = q.query_name),
  ...
```

reads the table again per group, correlated, which is the pattern [Percentage of Users Attended a Contest](../3-aggregate-functions/4-percentage-of-users-attended-a-contest.md) warned about. One `GROUP BY` with two aggregates reads it once.

On the division: `rating / position` with both columns integers returns a decimal in MySQL rather than truncating, which is why no `* 1.0` is needed here. PostgreSQL would do integer division and give `5/2 = 2`, so the portable form is `rating * 1.0 / position`. Worth writing that way by habit, since a query that is right in one engine and silently wrong in another is worse than one that fails.

---

### Remember this

Average the ratios when each one counts equally; sum the parts and divide when they stand for different sized things. A `GROUP BY` can carry as many aggregates as you need in a single pass, so two questions about one set of rows is one query. Keep the `ELSE 0` in a conditional average, or the denominator silently shrinks to the matching rows.
