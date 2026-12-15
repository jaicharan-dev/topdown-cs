---
id: 2-find-customer-referee
title: "584. Find Customer Referee"
description: "Why NULL is not a value, and why a plain not equals quietly drops the rows you wanted"
sidebar_position: 2
sidebar_class_name: sidebar-easy
---

<span className="badge badge--success margin-bottom--md">Easy</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Select</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">NULL</span>

**Background:** [NULL and three-valued logic](../0-essentials/1-null-and-three-valued-logic.md) · [how indexes work](../../dbms-essential/17-database-indexes-internal-data-structures.md) · [when not to index](../../dbms-additional/20-when-not-to-index.md)

> **Problem Statement:** Table `Customer` has `id`, `name`, and `referee_id`, the id of the customer who referred them. Find the names of the customers **not** referred by the customer with `id = 2`.

```text
Input:                               Output:
+----+------+------------+           +------+
| id | name | referee_id |           | name |
+----+------+------------+           +------+
| 1  | Will | null       |           | Will |
| 2  | Jane | null       |           | Jane |
| 3  | Alex | 2          |           | Bill |
| 4  | Bill | null       |           | Zack |
| 5  | Zack | 1          |           +------+
| 6  | Mark | 2          |
+----+------+------------+
```

---

### Picture it

A form with a box reading "who referred you?". Three kinds of form come back:

- the box says **2**
- the box says some other number
- the box is **empty**

You want everyone except the first kind. The obvious filter handles the second kind and silently loses the third, and that is the entire lesson of this problem.

---

### How to think about it

The natural first attempt:

```sql
SELECT name FROM Customer WHERE referee_id != 2;   -- wrong
```

This returns only Zack. Will, Jane and Bill vanish, even though none of them was referred by customer 2.

The reason is that **`NULL` is not a value. It means unknown.** So SQL does not ask "is this empty box different from 2?", it asks "is this *unknown thing* different from 2?", and the only honest answer is **unknown**. Comparing anything to `NULL` with `=`, `!=`, `<` or `>` yields `NULL` rather than true or false.

Then `WHERE` keeps a row only when the condition is **true**. Not false, and not unknown. So `NULL` rows are discarded as surely as failing ones, without an error and without a warning.

This is three-valued logic, and once you have seen it you will see it everywhere:

| referee_id | `referee_id != 2` | kept? |
|---|---|---|
| 2 | false | no |
| 1 | true | **yes** |
| NULL | **NULL** | no |

So the empty boxes have to be asked for explicitly, with the only operator that can inspect a `NULL`:

```sql
WHERE referee_id != 2 OR referee_id IS NULL
```

`IS NULL` is a separate test precisely because `= NULL` cannot work. Writing `referee_id = NULL` is not a syntax error, which is what makes it dangerous: it is valid SQL that is `NULL` for every row and therefore matches nothing.

---

### Walking through the example

| id | name | referee_id | `!= 2` | `IS NULL` | kept? |
|---|---|---|---|---|---|
| 1 | Will | NULL | NULL | true | **yes** |
| 2 | Jane | NULL | NULL | true | **yes** |
| 3 | Alex | 2 | false | false | no |
| 4 | Bill | NULL | NULL | true | **yes** |
| 5 | Zack | 1 | true | false | **yes** |
| 6 | Mark | 2 | false | false | no |

Four names, and note that Jane is in the answer. She is customer 2 herself, and she was not referred by anybody, so she belongs there. The question asks who was not referred by customer 2, not who is not customer 2.

---

### The query

```sql
SELECT name
FROM Customer
WHERE referee_id IS NULL
   OR referee_id != 2;
```

---

### What the database actually does

A scan with a three-valued test per row. The ordering of the two conditions makes no difference to the result, because `OR` is commutative even with `NULL` in play.

Two shorter forms turn up and are worth recognising:

```sql
WHERE IFNULL(referee_id, 0) != 2      -- MySQL
WHERE COALESCE(referee_id, 0) != 2    -- standard
```

Both substitute a stand-in for `NULL` so the comparison has something real to work with. They are correct here because `0` is not a possible id. They are also a trap in general: the moment the placeholder could be a genuine value, the filter starts lying. `IS NULL` says what you mean and keeps saying it when the data changes, so prefer it.

Wrapping a column in a function also makes the condition **non-sargable**, meaning an index on `referee_id` can no longer be used to satisfy it, because the index stores the column's values and not the function's. On six rows that is irrelevant. On six million it is the difference between a seek and a scan.

---

### Remember this

`NULL` means unknown, so every comparison against it is unknown, and `WHERE` keeps only what is true. Any filter on a nullable column needs to decide, out loud, what happens to the `NULL`s, and `IS NULL` is the only operator that can see them. Reach for `IS NULL` rather than `COALESCE`, which both hides the intent and costs you the index.
