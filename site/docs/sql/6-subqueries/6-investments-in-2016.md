---
id: 6-investments-in-2016
title: "585. Investments in 2016"
description: "Two conditions pointing opposite ways, both resolved by counting a value's occurrences"
sidebar_position: 6
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Subqueries</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Window counting</span>

**Background:** [window functions](../0-essentials/2-window-functions.md) · [ROW_NUMBER vs RANK vs DENSE_RANK](../../dbms-additional/23-rank-vs-dense-rank-vs-row-number.md) · [CTEs vs subqueries](../../dbms-additional/25-cte-vs-subquery.md)

> **Problem Statement:** `Insurance` has `pid`, `tiv_2015`, `tiv_2016`, `lat` and `lon`. Report the **sum of `tiv_2016`**, rounded to 2 decimals, for the policyholders who:
> - have the **same `tiv_2015`** as one or more other policyholders, **and**
> - are **not** located in the same city as any other policyholder, where a city is the `(lat, lon)` pair.

```text
Input:                                       Output:
+-----+----------+----------+------+-----+   +----------+
| pid | tiv_2015 | tiv_2016 | lat  | lon |   | tiv_2016 |
+-----+----------+----------+------+-----+   +----------+
| 1   | 10       | 5        | 10   | 10  |   | 45.00    |
| 2   | 20       | 20       | 20   | 20  |   +----------+
| 3   | 10       | 30       | 20   | 20  |
| 4   | 10       | 40       | 40   | 40  |
+-----+----------+----------+------+-----+
```

---

### Picture it

An insurer looking for a specific risk profile: policies whose 2015 value was **not unique**, held by people whose **location is** unique.

The two conditions pull in opposite directions, and that is the whole design of the problem. One wants a value that repeats; the other wants a value that does not. Both are answered by the same question asked of two different columns: **how many rows share this value?**

---

### How to think about it

Once you see both conditions as counts, the query writes itself:

```text
COUNT of rows with this tiv_2015   >  1     (shared)
COUNT of rows with this (lat, lon) =  1     (unique)
```

Three ways to compute those counts.

**Window functions**, which say it most directly:

```sql
SELECT tiv_2016,
       COUNT(*) OVER (PARTITION BY tiv_2015)   AS same_tiv,
       COUNT(*) OVER (PARTITION BY lat, lon)   AS same_city
FROM Insurance
```

Two windows over the same rows, partitioned differently. This is the real argument for window functions over `GROUP BY`: **one row can belong to several different groupings at once**, and a `GROUP BY` can only collapse along one of them. `PARTITION BY lat, lon` partitions on the pair, which is what "same city" means.

Then filter on both and sum, remembering from [Restaurant Growth](../6-subqueries/4-restaurant-growth.md) that a window function cannot be filtered in the same `WHERE`, so this needs one level of nesting.

**Correlated subqueries**, the pre-window form:

```sql
WHERE (SELECT COUNT(*) FROM Insurance b WHERE b.tiv_2015 = a.tiv_2015) > 1
  AND (SELECT COUNT(*) FROM Insurance c WHERE c.lat = a.lat AND c.lon = a.lon) = 1
```

Correct, readable, and re-scans the table twice per row.

**`IN` and `NOT IN` against grouped subqueries**, which is how this is usually written:

```sql
WHERE tiv_2015 IN (SELECT tiv_2015 FROM Insurance GROUP BY tiv_2015 HAVING COUNT(*) > 1)
  AND (lat, lon) IN (SELECT lat, lon FROM Insurance GROUP BY lat, lon HAVING COUNT(*) = 1)
```

Note the second one is phrased as `IN` a list of unique cities rather than `NOT IN` a list of shared ones. Both express the same condition and the `IN` form avoids the `NOT IN` null trap from [Employees Whose Manager Left the Company](../6-subqueries/1-employees-whose-manager-left-the-company.md) entirely. When you can state a condition positively, do.

**Two things to be careful about.**

The city is the **pair**, not either column. Policyholders 2 and 3 both sit at `(20, 20)`. Comparing `lat` alone would also catch anyone at latitude 20 with a different longitude, which is a different place.

Floating point coordinates are compared with `=`, which is generally a bad idea, since `20.0` and `19.999999999` are different cities to a database and the same place to everybody else. It works here because the data is clean integers. Real geospatial work rounds to a grid or uses a spatial type precisely because exact equality on floats is not a reliable notion of "same place".

---

### Walking through the example

Counting the two things for each row:

| pid | tiv_2015 | others with same tiv_2015 | (lat, lon) | others in same city | both? |
|---|---|---|---|---|---|
| 1 | 10 | pids 3 and 4, so **shared** | (10, 10) | none, **unique** | **yes** |
| 2 | 20 | none, unique | (20, 20) | pid 3, shared | no, fails both |
| 3 | 10 | pids 1 and 4, so shared | (20, 20) | pid 2, **shared** | no |
| 4 | 10 | pids 1 and 3, so **shared** | (40, 40) | none, **unique** | **yes** |

Policyholders 1 and 4 qualify, and their 2016 values are 5 and 40:

```text
5 + 40 = 45.00
```

Every row exercises a different combination. Row 2 fails both conditions, row 3 passes the first and fails the second, rows 1 and 4 pass both. A query getting either condition backwards produces a different sum rather than an empty result, so the arithmetic is the only way to tell.

---

### The query

```sql
SELECT ROUND(SUM(tiv_2016), 2) AS tiv_2016
FROM (
  SELECT tiv_2016,
         COUNT(*) OVER (PARTITION BY tiv_2015) AS tiv_matches,
         COUNT(*) OVER (PARTITION BY lat, lon) AS city_matches
  FROM Insurance
) t
WHERE tiv_matches > 1
  AND city_matches = 1;
```

---

### What the database actually does

Two window computations over the same input, which means two sorts or two hash passes, since the partitions differ. Then a filter and a sum.

An engine cannot share work between `PARTITION BY tiv_2015` and `PARTITION BY lat, lon`, because they order the data differently. So the window version is roughly two passes, which is still far better than the correlated version's two scans **per row**.

The `IN` version is also around two passes: each grouped subquery is materialised once into a small list, then probed. For this problem all three are instant; the ordering between them only matters at scale, and there the window and `IN` forms are comparable and the correlated form is not.

A detail about the rounding. `SUM` of a `DECIMAL` is exact, so `ROUND(..., 2)` here is formatting rather than error correction. Had `tiv_2016` been a `FLOAT`, the sum of many values would accumulate real error and the rounding would be hiding it rather than tidying it. This is the `DECIMAL` point from [Average Time of Process per Machine](../2-basic-joins/5-average-time-of-process-per-machine.md), and money columns are the reason it keeps coming up.

---

### Remember this

"Shared with another row" and "unique to this row" are the same question, a count of rows with the same value, compared against 1. `COUNT(*) OVER (PARTITION BY ...)` answers it per row without collapsing the rows, and one row can carry several such counts partitioned different ways, which a `GROUP BY` cannot do. State a condition positively with `IN` rather than negatively with `NOT IN` where you have the choice.
