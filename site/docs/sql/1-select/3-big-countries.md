---
id: 3-big-countries
title: "595. Big Countries"
description: "An OR filter, and why a condition that matches most of the table is faster without an index"
sidebar_position: 3
sidebar_class_name: sidebar-easy
---

<span className="badge badge--success margin-bottom--md">Easy</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Select</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">WHERE</span>

**Background:** [sargability](../0-essentials/6-sargability.md) · [how indexes work](../../dbms-essential/17-database-indexes-internal-data-structures.md) · [when not to index](../../dbms-additional/20-when-not-to-index.md)

> **Problem Statement:** Table `World` has `name`, `continent`, `area`, `population` and `gdp`. A country is **big** if its area is at least 3,000,000, **or** its population is at least 25,000,000. Return the name, population and area of the big countries.

```text
Input:                                                  Output:
+-------------+-----------+---------+------------+      +-------------+------------+---------+
| name        | continent | area    | population |      | name        | population | area    |
+-------------+-----------+---------+------------+      +-------------+------------+---------+
| Afghanistan | Asia      | 652230  | 25500100   |      | Afghanistan | 25500100   | 652230  |
| Albania     | Europe    | 28748   | 2831741    |      | Algeria     | 37100000   | 2381741 |
| Algeria     | Africa    | 2381741 | 37100000   |      +-------------+------------+---------+
| Andorra     | Europe    | 468     | 78115      |
| Angola      | Africa    | 1246700 | 20609294   |
+-------------+-----------+---------+------------+
```

---

### Picture it

Two doors into the same room. One is marked **big by land**, the other **big by people**. A country gets in through either one, and getting in through both does not get it in twice.

That last part matters. A row satisfying both conditions appears once in the output, because `WHERE` filters rows, it does not multiply them. People coming from a programming background sometimes expect two matches to produce two results; they do not.

---

### How to think about it

The question's **or** is `OR`, exactly as the previous problem's **and** was `AND`. The work is in reading the thresholds precisely:

> "at least 3,000,000"

**At least** means the boundary is included, so it is `>=` and not `>`. If the question had said "more than", it would be `>`. This is the kind of detail that costs a submission, because a dataset with a country at exactly 3,000,000 will expose the difference and most will not.

Then the columns. The question asks for name, population and area, and they appear in the output in that order. The `SELECT` list controls both which columns come back and the order they come back in, so write them in the order asked for rather than the order they sit in the table.

---

### Walking through the example

| name | area | population | area ≥ 3,000,000 | pop ≥ 25,000,000 | in? |
|---|---|---|---|---|---|
| Afghanistan | 652,230 | 25,500,100 | no | **yes** | **yes** |
| Albania | 28,748 | 2,831,741 | no | no | no |
| Algeria | 2,381,741 | 37,100,000 | no | **yes** | **yes** |
| Andorra | 468 | 78,115 | no | no | no |
| Angola | 1,246,700 | 20,609,294 | no | no | no |

Two countries get in, both through the population door. Neither is big by land, which is a reminder that an `OR` where one side never fires still needs the other side written correctly.

---

### The query

```sql
SELECT name, population, area
FROM World
WHERE area >= 3000000
   OR population >= 25000000;
```

---

### What the database actually does

A full scan, and here the interesting part is that a scan is genuinely the right plan even if indexes exist on both columns.

With an `OR`, an engine that wants to use indexes has to do an **index merge**: look up the matching rows in the area index, look them up again in the population index, remove the rows that appear in both, and then fetch each surviving row from the table. Every one of those fetches is a jump to a different place on disk. Reading the table start to finish is sequential, and sequential reading is far faster per row than jumping.

So the optimiser compares the two and picks the scan whenever the filter matches a decent fraction of the table, which here it does. The rough rule worth carrying: **an index pays off when it eliminates most of the rows, and costs you when it does not.** Under about 5 to 10% selected, the index usually wins; above that, the scan usually does.

This is also why `OR` across two different columns is harder to optimise than `AND` across two. With `AND` the engine can use the more selective index and test the other condition on the rows it fetches. With `OR` it cannot discard anything from one index alone, because the other condition might still let the row in.

---

### Remember this

**At least** is `>=`, **more than** is `>`, and the question's wording decides which. `OR` across two columns is the hard case for an index, because neither side can rule a row out on its own, which is why a full scan is often the fastest plan rather than a failure to find a better one.
