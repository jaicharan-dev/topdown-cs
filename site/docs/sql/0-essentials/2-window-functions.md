---
id: 2-window-functions
title: "Window Functions: What OVER() Actually Does"
description: "GROUP BY collapses rows to get an aggregate, a window function keeps them and puts the aggregate alongside, and that one difference is most of what you need"

sidebar_position: 2
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">SQL Essentials</span>

> **Interview Question:** "What is a window function and how does it differ from `GROUP BY`? What does `PARTITION BY` do? Why can a window function not be used in `WHERE` or `HAVING`, and what do you do instead?"

---

### Picture it

A spreadsheet of employees. Name, department, salary. Two hundred rows.

Your manager asks: **show me each person's salary next to their department's average.**

With `GROUP BY` you can get the department averages. Six departments, six rows. But now you have six rows and you were asked for two hundred, each one carrying a number computed from its neighbours. The aggregate destroyed exactly the detail you were asked to keep.

What you want is a **new column**. Every row stays. Beside each person, the average of the group that person belongs to. If you were doing it by hand in Excel you would sort by department, work out each department's average once, and then write that number down the side next to every member of that department.

That is a window function. The rows survive, and each one gets a value calculated from a **window** of other rows around it.

`GROUP BY` answers "what is the summary?". A window function answers "what is the summary, and where do I sit in it?".

---

### The proper terms

#### The defining difference

```sql
-- GROUP BY: 200 rows in, 6 rows out
SELECT dept_id, AVG(salary) FROM Employee GROUP BY dept_id;

-- Window: 200 rows in, 200 rows out
SELECT name, salary, AVG(salary) OVER (PARTITION BY dept_id) AS dept_avg
FROM Employee;
```

Same arithmetic, same `AVG`. The presence of `OVER` is what changes it from an operation that **collapses** rows into one that **annotates** them.

This is why window functions make comparison-to-the-group questions easy. Finding everyone paid above their department average takes a self join or a correlated subquery without them, and one window with a wrapper with them.

#### The anatomy of OVER()

```sql
<function>() OVER (
    PARTITION BY <columns>     -- which rows form this row's window
    ORDER BY <columns>         -- the order inside that window
    <frame>                    -- which slice of the ordered window to use
)
```

All three parts are optional. `OVER ()` empty means the window is **every row in the result**, which is how you put a grand total beside each row.

#### PARTITION BY

`PARTITION BY` divides the rows into independent groups, and the function restarts for each one. It is the same idea as `GROUP BY`'s grouping key, except the rows are not consumed.

```sql
AVG(salary) OVER (PARTITION BY dept_id)      -- average within the department
AVG(salary) OVER ()                          -- average across everybody
```

The important part: `PARTITION BY` and `GROUP BY` are independent. You can use both in one query, and then the window operates over the already-grouped rows.

#### ORDER BY inside OVER

`ORDER BY` inside `OVER` is not about presentation. It does two things.

For ranking and offset functions, it defines what "first" and "previous" mean, so it is mandatory for them.

For aggregates, adding `ORDER BY` silently changes the default frame from the whole partition to everything **up to the current row**, which converts the aggregate into a **running** one:

```sql
SUM(amount) OVER (PARTITION BY user_id)                      -- the user's total, same on every row
SUM(amount) OVER (PARTITION BY user_id ORDER BY paid_at)     -- running total, grows down the rows
```

That is a genuine surprise the first time. Nothing about the word `ORDER` suggests "and also turn this into a cumulative sum", but the standard defines the default frame as `RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW` once an order exists.

#### The three families

**Ranking.** `ROW_NUMBER`, `RANK`, `DENSE_RANK`, `NTILE`, `PERCENT_RANK`. They need `ORDER BY` and take no arguments. The differences between the first three are entirely about ties: `ROW_NUMBER` never ties, `RANK` ties and then skips, `DENSE_RANK` ties and does not skip.

**Aggregate.** `SUM`, `AVG`, `COUNT`, `MIN`, `MAX` with `OVER`. Any aggregate you know becomes a window function by adding the clause.

**Offset and value.** `LAG`, `LEAD`, `FIRST_VALUE`, `LAST_VALUE`, `NTH_VALUE`. These reach to another row in the window rather than summarising it, and they are covered on the next page.

#### Where they run, and why WHERE cannot see them

The logical order of a query puts window functions late:

```text
FROM -> ON -> JOIN -> WHERE -> GROUP BY -> HAVING
    -> WINDOW FUNCTIONS -> SELECT -> DISTINCT -> ORDER BY -> LIMIT
```

Windows are evaluated **after** `WHERE`, `GROUP BY` and `HAVING`. Two consequences follow.

First, a window function sees only the rows that survived `WHERE`. Filtering changes the window, so `AVG(salary) OVER ()` on a query filtered to one department is that department's average, not the company's.

Second, and this is the one they are testing, you **cannot filter on a window function** in `WHERE` or `HAVING`, because at the time those clauses run the value does not exist yet. This fails:

```sql
SELECT name, ROW_NUMBER() OVER (ORDER BY salary DESC) AS rn
FROM Employee
WHERE rn <= 3;             -- error: rn does not exist yet
```

The fix is to compute the window in an inner query and filter in an outer one, which gives the window somewhere to have already happened:

```sql
SELECT name, salary
FROM (
  SELECT name, salary, ROW_NUMBER() OVER (ORDER BY salary DESC) AS rn
  FROM Employee
) ranked
WHERE rn <= 3;
```

A CTE reads better and plans identically:

```sql
WITH ranked AS (
  SELECT name, salary, ROW_NUMBER() OVER (ORDER BY salary DESC) AS rn
  FROM Employee
)
SELECT name, salary FROM ranked WHERE rn <= 3;
```

Some engines offer `QUALIFY`, which filters on a window without the wrapper. Snowflake, BigQuery, DuckDB and Teradata have it. PostgreSQL, MySQL, SQL Server and SQLite do not, so the subquery is the portable answer.

---

### In code

The patterns worth recognising on sight.

```sql
-- Each row beside its group's average, and the gap
SELECT name, dept_id, salary,
       AVG(salary) OVER (PARTITION BY dept_id) AS dept_avg,
       salary - AVG(salary) OVER (PARTITION BY dept_id) AS above_avg
FROM Employee;

-- Top N per group: rank inside each partition, then filter outside
WITH ranked AS (
  SELECT name, dept_id, salary,
         DENSE_RANK() OVER (PARTITION BY dept_id ORDER BY salary DESC) AS r
  FROM Employee
)
SELECT * FROM ranked WHERE r <= 3;

-- Each row's share of its group
SELECT product, region, revenue,
       revenue * 100.0 / SUM(revenue) OVER (PARTITION BY region) AS pct_of_region
FROM Sales;

-- Deduplicate: keep the newest row per key
WITH numbered AS (
  SELECT *, ROW_NUMBER() OVER (PARTITION BY email ORDER BY created_at DESC) AS rn
  FROM Users
)
SELECT * FROM numbered WHERE rn = 1;
```

That last one is the pattern to memorise. "Keep one row per group, chosen by some ordering" comes up constantly, and `ROW_NUMBER` with a partition is the cleanest answer in every engine that has window functions.

Note the choice of ranking function matters. For top three salaries where ties should all be included, `DENSE_RANK` is correct and `ROW_NUMBER` would cut off mid-tie arbitrarily. For deduplication you want exactly one row, so `ROW_NUMBER` is correct and `DENSE_RANK` would keep all the ties.

---

### What they ask next

**"Can I use a window function and GROUP BY together?"**
Yes. `GROUP BY` runs first, then the window operates over the grouped rows. So `SUM(SUM(amount)) OVER ()` is legal and means "the total of the group totals", which looks strange and is correct.

**"What is the difference between RANK and DENSE_RANK?"**
Both give tied rows the same rank. `RANK` then skips, so two rows at 1 are followed by 3. `DENSE_RANK` does not, so they are followed by 2. `ROW_NUMBER` refuses to tie at all and breaks ties arbitrarily unless you add a tiebreaker column to the `ORDER BY`.

**"Are window functions slow?"**
They need the partition sorted, so the cost is roughly a sort per distinct `PARTITION BY` and `ORDER BY` combination. That is usually far cheaper than the self join or correlated subquery they replace, which can be quadratic. An index matching the partition and order columns can let the engine skip the sort.

**"Can a window function appear in WHERE if I alias it?"**
No. Aliasing does not change the evaluation order. `SELECT` is evaluated after `WHERE`, so neither the window nor its alias exists yet. This is the same reason a `SELECT` alias cannot be used in `WHERE` but can in `ORDER BY`.

**"What does an empty OVER() mean?"**
The window is every row of the result set, unpartitioned and unordered. `COUNT(*) OVER ()` beside each row gives the total row count, which is a neat way to get a total alongside detail in a single pass.

**The common wrong answer** is describing a window function as "a GROUP BY that keeps the other columns". That gets the feel right but hides the mechanism, and it does not explain why `WHERE` cannot filter on one. The accurate version is that it is evaluated after grouping and filtering, over a defined window of the surviving rows, and it produces a value per row rather than per group.

---

### Say this in the interview

*"A window function computes a value across a set of rows related to the current row, without collapsing them. That is the difference from GROUP BY. GROUP BY takes two hundred rows and returns six; a window function takes two hundred and returns two hundred, each with an extra column derived from its window. So `AVG(salary) OVER (PARTITION BY dept_id)` puts the department average beside every employee, which GROUP BY cannot do without a join back to the detail.*

*The OVER clause has three optional parts. PARTITION BY says which rows form the current row's window, playing the role GROUP BY's key plays but without consuming the rows. ORDER BY defines the order inside the window, which is mandatory for ranking and offset functions. And the frame narrows the window further. An empty OVER means every row in the result, so `COUNT(*) OVER ()` is the total count beside each row.*

*One subtlety worth calling out: adding ORDER BY to an aggregate window changes the default frame from the whole partition to everything up to the current row, so `SUM(amount) OVER (PARTITION BY user ORDER BY date)` is a running total rather than the user's grand total. That catches people, because nothing in the word ORDER suggests it.*

*They fall into three families. Ranking: ROW_NUMBER, RANK, DENSE_RANK, differing only in how they handle ties, where ROW_NUMBER never ties, RANK ties and skips, DENSE_RANK ties without skipping. Aggregates: any of SUM, AVG, COUNT, MIN, MAX with an OVER clause. And offset functions: LAG, LEAD, FIRST_VALUE, which reach to other rows rather than summarising.*

*On evaluation order, window functions run after FROM, WHERE, GROUP BY and HAVING but before DISTINCT and ORDER BY. Two things follow. The window only sees rows that survived WHERE, so filtering changes the result. And you cannot reference a window function in WHERE or HAVING, because it has not been computed at that point. The standard fix is to compute it in a subquery or CTE and filter in the outer query. Some engines have QUALIFY for exactly this, but it is not in PostgreSQL, MySQL or SQL Server, so the CTE is the portable answer.*

*The pattern I use most is deduplication: ROW_NUMBER partitioned by the key, ordered by recency, then keep rows where the number is one. And top N per group is the same shape with DENSE_RANK, choosing DENSE_RANK over ROW_NUMBER when tied rows should all be kept."*
