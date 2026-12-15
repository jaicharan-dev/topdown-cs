---
id: 9-string-functions
title: "String Functions and Pattern Matching"
description: "Concatenation, slicing, trimming and LIKE, the one-based indexing that catches everyone, and why almost every string predicate costs you the index"

sidebar_position: 9
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">SQL Essentials</span>

> **Interview Question:** "How do you concatenate, slice and trim strings in SQL, and where do the engines differ? What is the difference between `LIKE` and `REGEXP`? Why is `LIKE '%abc'` slow when `LIKE 'abc%'` is not?"

---

### Picture it

A filing cabinet of index cards, sorted by surname.

**"Find everyone whose surname starts with Meh."** The sorting does the work. You jump to the M section, run forward a little, and every match is sitting together in one contiguous run. You never touch the rest of the cabinet.

**"Find everyone whose surname ends in -walla."** The sorting is useless. Those names are scattered from Bhatiwalla to Sodawalla with everything else in between, and the only way to find them is to read every card.

Both questions are about the same column and they cost completely different amounts, because a sorted cabinet answers questions about **beginnings** and knows nothing about endings or middles.

That is the whole of `LIKE` performance, and most of what matters about string functions in SQL. The functions themselves are a vocabulary you look up; the thing worth understanding is which of them keep the cabinet useful.

---

### The proper terms

#### Concatenation, and the NULL hazard

```sql
first_name || ' ' || last_name          -- standard SQL, PostgreSQL, Oracle, SQLite
CONCAT(first_name, ' ', last_name)      -- MySQL, SQL Server, PostgreSQL
first_name + ' ' + last_name            -- SQL Server only
```

The `||` operator propagates NULL in PostgreSQL and Oracle, so one missing middle name blanks the entire result. MySQL's `CONCAT` returns NULL if any argument is NULL; SQL Server's `CONCAT` treats NULL as an empty string, which is the friendly behaviour and an inconsistency to remember.

`CONCAT_WS` takes a separator first and **skips NULL arguments**, inserting the separator only between the values that exist. It is almost always what you want for a full name:

```sql
CONCAT_WS(' ', first_name, middle_name, last_name)
```

#### Length, case and trimming

```sql
LENGTH(s)      -- characters in PostgreSQL and MySQL, BYTES in Oracle
CHAR_LENGTH(s) -- characters, explicitly
LEN(s)         -- SQL Server, and it ignores trailing spaces
UPPER(s), LOWER(s)
TRIM(s), LTRIM(s), RTRIM(s)
```

Two traps. SQL Server's `LEN` ignores trailing spaces while `DATALENGTH` does not. And in Oracle, `LENGTH` counts bytes for some types, so a multi-byte character counts as more than one; `LENGTHC` counts characters.

Standard `TRIM` can remove a specific character and choose an end, which many people never discover:

```sql
TRIM(LEADING '0' FROM account_no)
TRIM(BOTH '-' FROM code)
```

#### Slicing, and one-based indexing

**SQL strings are indexed from 1, not 0.** This is the single most common off-by-one in SQL for anyone arriving from another language.

```sql
SUBSTRING(s FROM 1 FOR 1)      -- standard: first character
SUBSTRING(s, 1, 1)             -- MySQL, SQL Server, PostgreSQL
SUBSTR(s, 1, 1)                -- Oracle, SQLite, MySQL
LEFT(s, 3) / RIGHT(s, 3)       -- most engines, often clearer
```

So capitalising a name, which is a recurring interview exercise:

```sql
-- MySQL
SELECT CONCAT(UPPER(LEFT(name, 1)), LOWER(SUBSTRING(name, 2))) AS name FROM Users;

-- PostgreSQL has a shortcut
SELECT INITCAP(name) FROM Users;
```

`SUBSTRING(name, 2)` with no length means "to the end", and on a one-character name it correctly returns an empty string rather than erroring.

Finding a position:

```sql
POSITION('@' IN email)        -- standard
INSTR(email, '@')             -- MySQL, Oracle, SQLite
CHARINDEX('@', email)         -- SQL Server
```

All return 1-based positions and **0 when not found**, not NULL. That matters: a `WHERE INSTR(...) > 0` is the idiomatic "contains" test.

#### LIKE

Two wildcards, and that is the whole language:

- `%` matches any sequence of characters, including none
- `_` matches exactly one character

```sql
WHERE name LIKE 'Meh%'       -- starts with
WHERE name LIKE '%walla'     -- ends with
WHERE name LIKE '%kumar%'    -- contains
WHERE code LIKE 'A_C'        -- A, any one character, C
```

To match a literal percent or underscore you need an escape:

```sql
WHERE discount_label LIKE '100\%' ESCAPE '\'
```

Forgetting this is a real bug: a search box that passes user text straight into a `LIKE` treats a typed `%` as "match anything", so searching for "50%" quietly returns everything starting with 50.

Case sensitivity depends on the **collation**, not on `LIKE`. MySQL's default collations are case-insensitive, so `LIKE 'meh%'` matches "Mehta". PostgreSQL is case-sensitive and provides `ILIKE` for the insensitive version. SQL Server depends on the column's collation. This is a frequent source of "it worked on my machine".

#### Why the leading wildcard is slow

An index on a text column is a sorted list. `LIKE 'Meh%'` is a **prefix**, and a prefix is a contiguous range in that sorted list, so the engine seeks to the start of it and walks until the prefix stops matching. That is an index range scan.

`LIKE '%walla'` is not a range in anything. The matching values are scattered throughout the ordering, so the engine must read every row and test it. Same for `LIKE '%kumar%'`.

This is sargability applied to text, and the consequences are the same: it is correct, and it is a full scan.

If you need suffix or substring search at scale, the answer is a different structure, not a cleverer `LIKE`:

- **Full text index**, when you are searching words: `MATCH ... AGAINST` in MySQL, `tsvector` in PostgreSQL, `CONTAINS` in SQL Server. These index words rather than the whole string.
- **Trigram index**, PostgreSQL's `pg_trgm` with a GIN index, which does make `LIKE '%kumar%'` fast by indexing three-character pieces.
- **A reversed column.** Store `REVERSE(name)`, index it, and turn "ends with walla" into "starts with allaw", which is a prefix again.

#### REGEXP

Regular expressions where `LIKE` is not expressive enough:

```sql
WHERE email REGEXP '^[A-Za-z][A-Za-z0-9._-]*@leetcode[.]com$'   -- MySQL
WHERE email ~  '^[A-Za-z]...'                                    -- PostgreSQL, case-sensitive
WHERE email ~* '^[a-z]...'                                       -- PostgreSQL, insensitive
```

Oracle uses `REGEXP_LIKE`. SQL Server has no built-in regex at all, which is worth knowing, and needs `LIKE` patterns or a CLR function.

Regex is **never sargable**. Every row is tested. Use it for correctness of matching, not for finding rows quickly, and pair it with a sargable predicate that narrows the set first where you can.

A detail that catches people: inside a character class, a dot is literal, so `[.]` and `\\.` both mean a literal dot and are clearer than relying on escaping rules that differ between engines.

#### Splitting and aggregating

Joining rows into one string:

```sql
GROUP_CONCAT(product ORDER BY product SEPARATOR ',')     -- MySQL
STRING_AGG(product, ',' ORDER BY product)                -- PostgreSQL, SQL Server
LISTAGG(product, ',') WITHIN GROUP (ORDER BY product)    -- Oracle
```

These are aggregates, so they belong with `GROUP BY`. MySQL's `GROUP_CONCAT` silently truncates at `group_concat_max_len`, which defaults to 1024 bytes, and that silent truncation has caused many quiet data bugs.

Going the other way, splitting a delimited string into rows, is engine-specific and usually a sign the data should have been normalised: `STRING_SPLIT` in SQL Server, `unnest(string_to_array(...))` in PostgreSQL, a recursive CTE or a numbers table in MySQL.

---

### In code

```sql
-- Fix capitalisation: first letter upper, rest lower
SELECT user_id,
       CONCAT(UPPER(LEFT(name, 1)), LOWER(SUBSTRING(name, 2))) AS name
FROM Users
ORDER BY user_id;

-- Everyone with a given condition code, where codes are space separated.
-- The OR is needed because 'DIAB1' could also appear mid-string as 'SADIAB1'.
SELECT * FROM Patients
WHERE conditions LIKE 'DIAB1%' OR conditions LIKE '% DIAB1%';

-- Products sold per day, as one comma separated list
SELECT sell_date,
       COUNT(DISTINCT product) AS num_sold,
       GROUP_CONCAT(DISTINCT product ORDER BY product SEPARATOR ',') AS products
FROM Activities
GROUP BY sell_date
ORDER BY sell_date;

-- Mask all but the last four digits
SELECT CONCAT(REPEAT('*', LENGTH(card_no) - 4), RIGHT(card_no, 4)) FROM Cards;
```

That second one is worth a moment. The naive `LIKE '%DIAB1%'` is wrong, because it matches a code that merely contains the text. Anchoring to either the start of the string or a preceding space is the correct reading, and it also lets the first branch use an index while the second cannot.

---

### What they ask next

**"Why is `LIKE 'abc%'` sargable but `LIKE '%abc'` not?"**
Because an index is sorted, and a prefix is a contiguous range in a sorted list while a suffix is not. The prefix becomes a range seek; the suffix forces a scan.

**"Is LIKE case-sensitive?"**
It depends on the collation of the column, not on `LIKE` itself. MySQL defaults to case-insensitive, PostgreSQL is case-sensitive and offers `ILIKE`, SQL Server follows the column collation.

**"How do you make a case-insensitive search use an index?"**
Use a case-insensitive collation, or store a lowercase copy and index that, or create an expression index on `LOWER(column)`. Wrapping the column in `LOWER` inside the `WHERE` clause without such an index gives up the index.

**"What is the difference between CHAR and VARCHAR for comparison?"**
`CHAR` is blank-padded to its length, and the standard says trailing spaces are ignored when comparing, so `'a '` equals `'a'`. That can make a `CHAR` comparison behave unexpectedly, and `LENGTH` on a `CHAR` column returns the padded length in some engines.

**"How do you concatenate safely when a column may be NULL?"**
`CONCAT_WS`, which skips NULLs, or wrap each nullable part in `COALESCE`. Plain `||` in PostgreSQL and Oracle returns NULL if any operand is NULL.

**"Are string functions in SELECT a performance problem?"**
No. `SELECT`, `GROUP BY` and `ORDER BY` run after the rows are read, so the function cost is per returned row and usually trivial. The problem is specifically a function in `WHERE`, where it must be computed for every candidate row and the index is lost.

**The common wrong answer** is reciting the function names. The functions differ across engines and are easy to look up; what the question is testing is whether you know which string predicates can use an index, that strings are indexed from 1, and that case sensitivity is a property of the collation.

---

### Say this in the interview

*"The functions themselves are a vocabulary, and the parts worth knowing are where the engines differ and which predicates keep an index usable.*

*For concatenation, the double pipe operator is standard and propagates NULL in PostgreSQL and Oracle, so one missing middle name blanks the whole string. CONCAT differs: MySQL returns NULL if any argument is NULL, SQL Server treats NULL as empty. CONCAT_WS takes the separator first and skips NULLs, which is what I use for names.*

*For slicing, the thing to say out loud is that SQL strings are one-indexed, not zero. SUBSTRING of name from 1 for 1 is the first character. Position functions also return 1-based positions and return zero when not found rather than NULL, which is why the idiomatic contains test compares greater than zero.*

*LIKE has exactly two wildcards, percent for any sequence and underscore for one character, and a literal percent needs an ESCAPE clause. That one matters in practice: passing user input straight into LIKE means someone typing a percent sign gets a wildcard, so a search for fifty percent returns everything beginning with fifty. Case sensitivity comes from the collation rather than from LIKE, so MySQL is insensitive by default, PostgreSQL is sensitive and has ILIKE.*

*The performance answer is the important one. An index on a text column is a sorted list, so LIKE with a trailing wildcard is a prefix, which is a contiguous range, and the engine seeks it. A leading wildcard is not a range in anything, so every row is read and tested. That is sargability applied to text. If I genuinely need substring or suffix search at scale, the answer is a different structure, not a better LIKE: a full text index for word search, a trigram index in PostgreSQL which does make a contains query fast, or storing the reversed string and indexing that so a suffix becomes a prefix.*

*Regex, via REGEXP or the tilde operator, is for expressing a match that LIKE cannot. It is never sargable, so every row is tested, and SQL Server has no built-in regex at all.*

*For aggregating strings, GROUP_CONCAT in MySQL, STRING_AGG in PostgreSQL and SQL Server, LISTAGG in Oracle. One practical warning: GROUP_CONCAT truncates silently at group_concat_max_len, a thousand and twenty four bytes by default, which is an easy data bug to miss."*
