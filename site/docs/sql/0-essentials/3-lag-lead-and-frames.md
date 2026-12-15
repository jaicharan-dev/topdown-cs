---
id: 3-lag-lead-and-frames
title: "LAG, LEAD and Window Frames"
description: "Reaching at the previous row, and the frame clause that decides how much of the window an aggregate can actually see"

sidebar_position: 3
sidebar_class_name: sidebar-hard
---

<span className="badge badge--danger margin-bottom--md">Hard</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">SQL Essentials</span>

> **Interview Question:** "What do `LAG` and `LEAD` do? What is a window frame, and what is the difference between `ROWS` and `RANGE`? Why does `LAST_VALUE` usually return the current row instead of the last one, and how would you write a seven day moving average?"

---

### Picture it

A ledger, one line a day, and a ruler lying across it.

Most questions about a ledger are really about the **ruler**. "What did I spend today compared to yesterday" puts the ruler across two lines. "What is my running total" lays it from the first line down to the one you are on. "What is my seven day average" makes it a short ruler that slides down the page, always covering today and the six days above.

`PARTITION BY` chose which ledger. `ORDER BY` put the lines in date order. The **frame** is the ruler: of the ordered rows, which ones can this calculation actually see?

Everything on this page is either reaching at one specific line (`LAG`, `LEAD`) or choosing how long the ruler is (the frame clause).

---

### The proper terms

#### LAG and LEAD

`LAG` reaches backwards in the ordered window, `LEAD` forwards.

```sql
LAG(expression, offset, default) OVER (PARTITION BY ... ORDER BY ...)
```

`offset` defaults to 1, and `default` is what you get when the reach goes off the end, defaulting to NULL.

```sql
SELECT recordDate, temperature,
       LAG(temperature)  OVER (ORDER BY recordDate) AS yesterday,
       LEAD(temperature) OVER (ORDER BY recordDate) AS tomorrow
FROM Weather;
```

The first row has no yesterday, so `yesterday` is NULL there. The last row has no tomorrow. That is usually correct behaviour and occasionally needs the third argument:

```sql
LAG(temperature, 1, 0) OVER (ORDER BY recordDate)   -- treat the missing one as 0
```

**The trap that matters.** `LAG` gives you the previous **row**, which is not the previous **day** unless the data has no gaps. If the diary skips 3 March, then the row for 4 March has 2 March as its `LAG`. If your question says "compared to the previous day" you must check the date as well:

```sql
SELECT id FROM (
  SELECT id, temperature, recordDate,
         LAG(temperature) OVER (ORDER BY recordDate) AS prev_temp,
         LAG(recordDate)  OVER (ORDER BY recordDate) AS prev_date
  FROM Weather
) t
WHERE temperature > prev_temp
  AND recordDate = prev_date + INTERVAL 1 DAY;
```

A self join on the date arithmetic handles the gap without being told. The window function has to be told. Neither is better; they answer slightly different questions.

#### FIRST_VALUE, LAST_VALUE, and why LAST_VALUE disappoints

`FIRST_VALUE` and `LAST_VALUE` return a value from an end of the frame.

```sql
FIRST_VALUE(salary) OVER (PARTITION BY dept_id ORDER BY salary DESC)   -- top salary in dept
LAST_VALUE(salary)  OVER (PARTITION BY dept_id ORDER BY salary DESC)   -- surprisingly, the current row's
```

`FIRST_VALUE` behaves as expected. `LAST_VALUE` almost never does, and this is a favourite interview question.

The reason is the **default frame**. Once you write `ORDER BY` inside `OVER`, the implicit frame becomes "from the start of the partition to the current row". The last row of *that* frame is the current row. So `LAST_VALUE` faithfully returns the value of the row you are standing on.

To get the actual last value of the partition you must widen the frame yourself:

```sql
LAST_VALUE(salary) OVER (
  PARTITION BY dept_id ORDER BY salary DESC
  ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING
)
```

Many people sidestep it entirely by using `FIRST_VALUE` with the order reversed, which needs no frame clause and is harder to get wrong.

#### What a frame is

The frame clause narrows the window to a slice around the current row:

```text
ROWS | RANGE  BETWEEN <start> AND <end>
```

where each bound is one of `UNBOUNDED PRECEDING`, `n PRECEDING`, `CURRENT ROW`, `n FOLLOWING`, `UNBOUNDED FOLLOWING`.

```sql
ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW      -- running total
ROWS BETWEEN 6 PRECEDING AND CURRENT ROW              -- 7 row moving window
ROWS BETWEEN 3 PRECEDING AND 3 FOLLOWING              -- centred 7 row window
ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING   -- the whole partition
```

The frame only applies to aggregate and value functions. Ranking functions ignore it, because a rank is defined by the ordering rather than by a slice.

#### The default frame, which is the source of most confusion

| what you wrote | frame you got |
|---|---|
| `OVER (PARTITION BY x)` | the entire partition |
| `OVER (PARTITION BY x ORDER BY y)` | `RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW` |

Adding `ORDER BY` changes the frame. That is why `SUM(...) OVER (ORDER BY d)` is a running total while `SUM(...) OVER ()` is a grand total, and why `LAST_VALUE` misbehaves. If a window aggregate gives you a number that grows down the page when you wanted a constant, this is why.

#### ROWS against RANGE

Both take the same bounds and differ in what a bound counts.

**`ROWS`** counts physical rows. `2 PRECEDING` means the two rows above, whatever they contain.

**`RANGE`** counts by **value** of the `ORDER BY` column, and treats rows with the same value as **peers** that all enter or leave the frame together.

The difference shows up the moment there are ties:

```text
ORDER BY score, with scores 10, 20, 20, 30

Current row = the first 20
  ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW  -> 10, 20          (2 rows)
  RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW -> 10, 20, 20      (3 rows, peers included)
```

So a running total built with the default `RANGE` frame gives **both** tied rows the same cumulative value, jumping past them together. With `ROWS` they get different values. Neither is wrong; they answer different questions, and the default being `RANGE` means you get peer behaviour unless you asked for otherwise.

`RANGE` with a numeric or interval offset, like `RANGE BETWEEN INTERVAL '7' DAY PRECEDING AND CURRENT ROW`, is the genuinely useful form: it is a seven **day** window rather than a seven **row** window, so it is correct even when days are missing. PostgreSQL and Oracle support it; MySQL and SQL Server are more limited.

#### Moving averages

A moving average is just an aggregate with a short frame:

```sql
SELECT visited_on,
       SUM(amount)  OVER (ORDER BY visited_on ROWS BETWEEN 6 PRECEDING AND CURRENT ROW) AS week_total,
       AVG(amount)  OVER (ORDER BY visited_on ROWS BETWEEN 6 PRECEDING AND CURRENT ROW) AS week_avg
FROM DailySales;
```

Two things to be careful about. The first six rows have fewer than seven rows behind them, so their average is over a short window rather than NULL, and most questions want those rows excluded. And `ROWS` assumes one row per day; if a day can be missing, use the `RANGE` interval form or build a calendar table first.

---

### In code

Gaps and islands, the pattern these functions exist for. The question is "find runs of consecutive things", and the standard answer is a subtraction trick.

```sql
-- Consecutive login days per user.
-- row_number advances by 1 per row; the date advances by 1 per *consecutive* row.
-- So (date - row_number) is constant within a run and changes between runs.
WITH marked AS (
  SELECT user_id, login_date,
         login_date - INTERVAL ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY login_date) DAY AS grp
  FROM Logins
)
SELECT user_id, MIN(login_date) AS run_start, MAX(login_date) AS run_end, COUNT(*) AS run_length
FROM marked
GROUP BY user_id, grp
HAVING COUNT(*) >= 3;
```

The other classic shape, detecting a change and numbering the blocks it creates:

```sql
-- Number each block of consecutive equal values
WITH flagged AS (
  SELECT id, status,
         CASE WHEN status = LAG(status) OVER (ORDER BY id) THEN 0 ELSE 1 END AS is_new_block
  FROM Events
),
numbered AS (
  SELECT *, SUM(is_new_block) OVER (ORDER BY id) AS block_id
  FROM flagged
)
SELECT block_id, status, COUNT(*) FROM numbered GROUP BY block_id, status;
```

A running `SUM` over a column of zeroes and ones turns "where did it change" into "which block am I in". That combination, `LAG` to detect the change and a running `SUM` to label the groups, solves a surprising share of sequence questions.

---

### What they ask next

**"Why does my LAST_VALUE return the current row?"**
Because `ORDER BY` set the default frame to end at the current row. Add `ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING`, or use `FIRST_VALUE` with the opposite ordering.

**"When should I use RANGE instead of ROWS?"**
Use `RANGE` when ties should be treated as one unit, or when you want a window measured in units of the ordering column such as seven days rather than seven rows. Use `ROWS` when you mean a literal count of rows, which is most of the time. Be explicit either way; relying on the default is how the tie behaviour surprises you.

**"Can LAG look at a column that is itself a window function?"**
Not in the same `SELECT`. Window functions are all evaluated in one phase, so one cannot consume another's output. Nest them in a CTE.

**"What happens with LAG at the partition boundary?"**
It does not cross it. The first row of each partition has no preceding row, so `LAG` returns the default, NULL unless you supplied one.

**"Is a self join or LAG better for comparing with the previous row?"**
`LAG` is usually faster, because it is one ordered pass rather than a join, and it is clearer. The self join is better when rows are related by something other than adjacency in an order, such as a date exactly one day earlier, because it handles gaps without extra conditions.

**The common wrong answer** is treating the frame as decoration. Most window function bugs are frame bugs: a running total that was meant to be a grand total, a `LAST_VALUE` returning the current row, a moving average over rows when it should have been over days. Say the frame out loud when you write one.

---

### Say this in the interview

*"LAG and LEAD are offset functions. They return a value from a row at a fixed distance from the current row within the ordered window, backwards for LAG and forwards for LEAD. They take an offset defaulting to one and a default value for when the reach falls off the edge of the partition, which is otherwise NULL. They do not cross a partition boundary, so the first row of each partition has no LAG.*

*The thing to be careful about is that LAG gives the previous row, not the previous period. If dates can be missing, the row before 4 March might be 2 March, so a question about consecutive days needs an explicit date check alongside the LAG. A self join on date arithmetic handles that implicitly, which is the one case I would still prefer a self join.*

*A frame narrows the window to a slice around the current row, written as ROWS or RANGE BETWEEN a start and an end bound. It applies to aggregate and value functions, not to ranking functions, since a rank is defined by the ordering rather than a slice. The crucial detail is the default: with no ORDER BY the frame is the whole partition, but the moment you add ORDER BY it silently becomes RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW. That is why adding an order turns SUM into a running total, and why LAST_VALUE normally returns the current row, since the current row is the last row of that default frame. I either widen the frame explicitly or use FIRST_VALUE with the ordering reversed.*

*ROWS and RANGE take the same bounds but count differently. ROWS counts physical rows. RANGE counts by the value of the ordering column and treats equal values as peers that enter and leave the frame together, so with ties a RANGE running total gives both tied rows the same cumulative figure. RANGE with an interval, such as seven days preceding, is the genuinely valuable form because it is correct when days are missing, though support varies: PostgreSQL and Oracle have it, MySQL and SQL Server are more limited.*

*A moving average is an aggregate with a short frame, so AVG over ROWS BETWEEN 6 PRECEDING AND CURRENT ROW is a seven row average, remembering that the first six rows average over a partial window rather than returning NULL.*

*The pattern these really exist for is gaps and islands. Subtracting a ROW_NUMBER from a date gives a value that stays constant across a consecutive run and changes between runs, so grouping by it finds the runs. The variant is LAG to detect where a value changes, then a running SUM over that zero-one flag to number the blocks. Between those two shapes you can answer most sequence questions."*
