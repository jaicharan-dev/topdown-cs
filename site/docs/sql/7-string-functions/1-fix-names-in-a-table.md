---
id: 1-fix-names-in-a-table
title: "1667. Fix Names in a Table"
description: "Rebuilding a string from two pieces, and the one-based indexing that catches everyone"
sidebar_position: 1
sidebar_class_name: sidebar-easy
---

<span className="badge badge--success margin-bottom--md">Easy</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">String Functions</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">CONCAT</span>

**Background:** [sargability](../0-essentials/6-sargability.md) · [how indexes work](../../dbms-essential/17-database-indexes-internal-data-structures.md) · [when not to index](../../dbms-additional/20-when-not-to-index.md)

> **Problem Statement:** `Users` has `user_id` and `name`. Fix the names so that **only the first character is uppercase** and the rest are lowercase. Return the result ordered by `user_id`.

```text
Input:                   Output:
+---------+-------+      +---------+-------+
| user_id | name  |      | user_id | name  |
+---------+-------+      +---------+-------+
| 1       | aLice |      | 1       | Alice |
| 2       | bOB   |      | 2       | Bob   |
+---------+-------+      +---------+-------+
```

---

### Picture it

Names typed in by people who were not paying attention to the shift key. You want them in title case: one capital at the front, everything else down.

A string is not editable in place here. You take it apart and build a new one, which is how every string transformation in SQL works.

---

### How to think about it

Two pieces, concatenated:

1. the first character, uppercased
2. everything from the second character onward, lowercased

```sql
CONCAT(UPPER(SUBSTRING(name, 1, 1)), LOWER(SUBSTRING(name, 2)))
```

**SQL strings are one-indexed.** `SUBSTRING(name, 1, 1)` is the first character, and `SUBSTRING(name, 2)` is everything from the second onward. Coming from almost any programming language this is the thing that trips you: there is no character at position 0, and `SUBSTRING(name, 0, 1)` returns an empty string in MySQL rather than the first character.

The two-argument form `SUBSTRING(name, 2)` runs to the end, and the three-argument form takes a length rather than an end position. `SUBSTRING(name, 2, 3)` is three characters starting at the second, not characters 2 to 3.

**`SUBSTRING` past the end is safe.** A one-character name gives `SUBSTRING(name, 2)` an empty string rather than an error or a null, so `CONCAT('A', '')` is `'A'` and single-letter names work without a special case. That is worth checking rather than assuming, because the equivalent in some languages raises.

**`CONCAT` and `NULL`.** In MySQL, `CONCAT` returns `NULL` if **any** argument is null, so a null name yields a null result rather than a partial string. `CONCAT_WS` ignores nulls instead. In Oracle and PostgreSQL the `||` operator has its own rules, and the standard says `||` with a null gives null. If nulls are possible, decide explicitly rather than discovering the behaviour.

The names also reveal how little standardised here. `SUBSTRING`, `SUBSTR` and `MID` are the same function in MySQL; SQL Server wants `SUBSTRING` with all three arguments and uses `+` rather than `CONCAT` for joining, though modern versions have `CONCAT` too. **String functions are the least portable corner of SQL**, which is worth knowing before you write a thousand lines of them.

Note `LEFT(name, 1)` is a neater way to say the first character, and `RIGHT` exists too. Worth knowing, both for writing and for reading other people's queries.

---

### Walking through the example

**`'aLice'`**

```text
SUBSTRING('aLice', 1, 1) = 'a'    ->  UPPER  ->  'A'
SUBSTRING('aLice', 2)    = 'Lice' ->  LOWER  ->  'lice'
CONCAT('A', 'lice')      = 'Alice'
```

**`'bOB'`**

```text
SUBSTRING('bOB', 1, 1) = 'b'   ->  UPPER  ->  'B'
SUBSTRING('bOB', 2)    = 'OB'  ->  LOWER  ->  'ob'
CONCAT('B', 'ob')      = 'Bob'
```

The second name matters because the tail needs lowering. A solution that only uppercases the first letter returns `'BOB'`, which looks almost right. Both halves of the transformation have to happen.

---

### The query

```sql
SELECT user_id,
       CONCAT(UPPER(LEFT(name, 1)), LOWER(SUBSTRING(name, 2))) AS name
FROM Users
ORDER BY user_id;
```

---

### What the database actually does

A scan with a string expression per row, then a sort. The sort is by the primary key, so an index supplies the order and there is no sorting to do.

The interesting point is what this query is **not** doing: it is not changing the table. The stored names are still `'aLice'` and `'bOB'`, and the fix exists only in the result. To change the data you would need:

```sql
UPDATE Users SET name = CONCAT(UPPER(LEFT(name, 1)), LOWER(SUBSTRING(name, 2)));
```

Which of those you want is a real decision. Repairing on read means every query has to remember the rule and the bad data stays bad. Repairing on write means fixing it once, and then **the data is clean only until the next bad insert**, so it usually wants a constraint or a trigger to stay clean. This is the same observation as the default price of 10 in [Product Price at a Given Date](../5-advanced-select-and-joins/5-product-price-at-a-given-date.md): a rule living in a query is a rule that every future query has to know about.

One caution if you ever run the `UPDATE`: it is not idempotent in the presence of names that are legitimately mixed case. `'McDonald'` becomes `'Mcdonald'`, and `"O'Brien"` and `'van der Berg'` have their own conventions. Title casing is a genuinely hard problem that looks like an easy one, and the correct answer for human names is usually to store what the person typed.

---

### Remember this

SQL strings are one-indexed, so the first character is `SUBSTRING(s, 1, 1)` and the rest is `SUBSTRING(s, 2)`, whose third argument when present is a length rather than an end position. `CONCAT` with a null argument gives null in MySQL. A `SELECT` that fixes data fixes only the output; changing the stored rows needs an `UPDATE`, and keeping them fixed needs a constraint.
