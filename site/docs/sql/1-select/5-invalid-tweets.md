---
id: 5-invalid-tweets
title: "1683. Invalid Tweets"
description: "Counting characters rather than bytes, and the one place that distinction stops being academic"
sidebar_position: 5
sidebar_class_name: sidebar-easy
---

<span className="badge badge--success margin-bottom--md">Easy</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Select</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">String functions</span>

**Background:** [sargability](../0-essentials/6-sargability.md) · [how indexes work](../../dbms-essential/17-database-indexes-internal-data-structures.md) · [when not to index](../../dbms-additional/20-when-not-to-index.md)

> **Problem Statement:** Table `Tweets` has `tweet_id` and `content`. A tweet is **invalid** if the number of characters in its content is **strictly greater than 15**. Return the ids of the invalid tweets.

```text
Input:                                        Output:
+----------+-----------------------------+    +----------+
| tweet_id | content                     |    | tweet_id |
+----------+-----------------------------+    +----------+
| 1        | Let us Code                 |    | 2        |
| 2        | More than fifteen chars are |    +----------+
+----------+-----------------------------+
                                               "Let us Code" is 11
                                               the other is 28
```

---

### Picture it

A length limit on a form. You are handed the submissions and asked which ones ran over. Count the characters, compare to the limit, keep the ones above it.

---

### How to think about it

The only new idea is a function in the `WHERE` clause. Up to now the conditions compared a column to a constant; here the comparison is between the **result of a function applied to a column** and a constant, which is allowed anywhere an expression is.

```sql
WHERE CHAR_LENGTH(content) > 15
```

Note `>` and not `>=`. The question says **strictly greater than 15**, so a tweet of exactly 15 characters is valid. As with the thresholds in [Big Countries](../1-select/3-big-countries.md), the wording decides the operator.

Then the part worth actually learning here: **which length function.**

- `CHAR_LENGTH(s)` counts **characters**.
- `LENGTH(s)` counts **bytes**, in MySQL.

For plain English text in a single-byte encoding they return the same number, which is why the difference is easy to miss. The moment the content contains anything outside ASCII they diverge, because UTF-8 spends two to four bytes on those characters. An accented letter is two bytes, most emoji are four. A 10 character tweet with five emoji is 10 characters and 30 bytes, so `LENGTH` calls it invalid and `CHAR_LENGTH` does not.

A tweet is a length in characters as far as a human is concerned, so `CHAR_LENGTH` is the correct one, and it is correct for reasons that outlive this exercise. The engines differ on naming, which is worth knowing when you move between them:

| | characters | bytes |
|---|---|---|
| MySQL | `CHAR_LENGTH` | `LENGTH` |
| PostgreSQL | `LENGTH` or `CHAR_LENGTH` | `OCTET_LENGTH` |
| SQL Server | `LEN` | `DATALENGTH` |

PostgreSQL's `LENGTH` counting characters while MySQL's counts bytes is exactly the sort of thing that turns a working query into a subtly broken one after a migration.

---

### Walking through the example

| id | content | characters | > 15? |
|---|---|---|---|
| 1 | `Let us Code` | 11 | no |
| 2 | `More than fifteen chars are` | 28 | **yes** |

One row survives.

---

### The query

```sql
SELECT tweet_id
FROM Tweets
WHERE CHAR_LENGTH(content) > 15;
```

---

### What the database actually does

A scan, computing the length of every row's content and comparing it.

This query cannot use an index on `content`, and the reason is the general one from the referee problem: the index stores the **values** of `content`, in order, and nothing in that ordering tells you anything about their lengths. The strings beginning with `a` sit together; the strings of length 16 are scattered through the whole index. A condition wrapped around a column in a function is **non-sargable** and the engine must evaluate it per row.

If this filter ran constantly on a large table, the fix would be to store the length as its own column, maintained by the database rather than by the application:

```sql
ALTER TABLE Tweets
  ADD content_length INT AS (CHAR_LENGTH(content)) STORED,
  ADD INDEX (content_length);
```

A generated column is computed by the engine on every write, so it cannot drift from the content the way an application-maintained column eventually does. Now the filter is `WHERE content_length > 15`, which is sargable, and an index can satisfy it directly. That is the general escape from non-sargability: do not make the query cleverer, make the stored data answer the question you keep asking.

---

### Remember this

`CHAR_LENGTH` counts characters and `LENGTH` counts bytes in MySQL, and they only agree while the text stays ASCII. **Strictly greater** is `>`, not `>=`. Any function wrapped around a column kills the index on it, and the way out is a stored generated column holding the value you keep filtering on.
