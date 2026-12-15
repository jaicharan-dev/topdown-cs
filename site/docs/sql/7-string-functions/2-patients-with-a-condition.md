---
id: 2-patients-with-a-condition
title: "1527. Patients With a Condition"
description: "Why LIKE %DIAB1% is wrong, and what a delimited list in one column costs you"
sidebar_position: 2
sidebar_class_name: sidebar-easy
---

<span className="badge badge--success margin-bottom--md">Easy</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">String Functions</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">LIKE</span>

**Background:** [sargability](../0-essentials/6-sargability.md) · [how indexes work](../../dbms-essential/17-database-indexes-internal-data-structures.md) · [when not to index](../../dbms-additional/20-when-not-to-index.md)

> **Problem Statement:** `Patients` has `patient_id`, `patient_name` and `conditions`, a **space-separated list** of condition codes. Find the patients who have **Type I Diabetes**, whose codes start with the prefix `DIAB1`.

```text
Input:                                         Output:
+------------+--------------+--------------+   +------------+--------------+--------------+
| patient_id | patient_name | conditions   |   | patient_id | patient_name | conditions   |
+------------+--------------+--------------+   +------------+--------------+--------------+
| 1          | Daniel       | YFEV COUGH   |   | 3          | Bob          | DIAB100 MYOP |
| 2          | Alice        |              |   | 4          | George       | ACNE DIAB100 |
| 3          | Bob          | DIAB100 MYOP |   +------------+--------------+--------------+
| 4          | George       | ACNE DIAB100 |
| 5          | Alain        | DIAB201      |
+------------+--------------+--------------+
```

---

### Picture it

A medical record where all of a patient's conditions are crammed into one text field, separated by spaces. You want everyone with a code **beginning** `DIAB1`.

The difficulty is that a code can sit anywhere in the list, and a naive substring search also matches codes that merely **contain** the prefix in the middle.

---

### How to think about it

The obvious attempt:

```sql
WHERE conditions LIKE '%DIAB1%'      -- wrong
```

This matches `DIAB100`, correctly. It also matches a hypothetical `SADIAB100`, where `DIAB1` appears mid-code and means nothing of the sort. LeetCode's hidden tests include exactly that, which is why the problem exists.

The requirement is that `DIAB1` begins a **code**, and a code begins either at the very start of the field or just after a space. Those are two cases, so two patterns:

```sql
WHERE conditions LIKE 'DIAB1%'       -- first code in the list
   OR conditions LIKE '% DIAB1%'     -- any later code, preceded by a space
```

The space in the second pattern is what makes it a word boundary. Without it you are back to the substring match.

**`LIKE` wildcards**, which are the whole of its language:

| | |
|---|---|
| `%` | any sequence of characters, including none |
| `_` | exactly one character |

That is it. `LIKE` has no alternation, no repetition counts and no anchors beyond the implicit ones, which is why two patterns joined by `OR` is the idiomatic way to express "at a word boundary" with it.

A regular expression says it in one go, and this problem's section is named for it:

```sql
WHERE conditions REGEXP '\\bDIAB1'
```

`\b` is a word boundary. Note `DIAB201` contains no `DIAB1` at all, so it is excluded by every version, and Alice's empty string matches nothing.

**The real lesson is about the schema.** A space-separated list in a column breaks first normal form, and every consequence of that shows up here:

- You cannot index it usefully, so every query is a full scan.
- Matching requires string gymnastics that are easy to get subtly wrong.
- Nothing stops a typo, a double space, or an invented code.
- Counting how many patients have a given condition is awkward; joining to a conditions table is impossible.

The normalised design is a `PatientConditions` table with one row per patient per condition, and then this query is `WHERE code LIKE 'DIAB1%'` against an indexed column, with no boundary problem at all because each code is its own row. When you meet a delimited list in a column in real work, this is the argument for changing it, and this query is the kind of thing you have to write until somebody does.

---

### Walking through the example

| patient | conditions | `'DIAB1%'` | `'% DIAB1%'` | in? |
|---|---|---|---|---|
| 1 Daniel | `YFEV COUGH` | no | no | no |
| 2 Alice | (empty) | no | no | no |
| 3 Bob | `DIAB100 MYOP` | **yes**, at the start | no | **yes** |
| 4 George | `ACNE DIAB100` | no | **yes**, after a space | **yes** |
| 5 Alain | `DIAB201` | no | no | no |

Bob and George, each matched by a different pattern, which is why both are needed. Alain's `DIAB201` is Type II diabetes and is correctly excluded, since the prefix is `DIAB1` and not `DIAB`.

---

### The query

```sql
SELECT patient_id, patient_name, conditions
FROM Patients
WHERE conditions LIKE 'DIAB1%'
   OR conditions LIKE '% DIAB1%';
```

---

### What the database actually does

A full scan testing two patterns per row. There is no way around the scan, and the reason is worth understanding because it governs all text searching.

A B-tree index on a text column stores the values **in sorted order**, which makes it excellent at finding strings by their **prefix**: everything beginning `DIAB1` sits together, so `LIKE 'DIAB1%'` on an indexed column is a range scan. That is why the first pattern alone could use an index.

`LIKE '% DIAB1%'` cannot, because a leading wildcard means the match can start anywhere, and sorted order tells you nothing about what appears in the middle of a string. **A leading `%` kills the index**, every time, in every engine. It is the string equivalent of the non-sargability rule from [Invalid Tweets](../1-select/5-invalid-tweets.md).

When you genuinely need to search inside text, the answer is a different kind of index:

- a **full-text index**, which tokenises the text into words and indexes those, turning a mid-string word search into a lookup;
- a **trigram index** (PostgreSQL's `pg_trgm`), which indexes every three-character sequence and can accelerate arbitrary substring matching;
- or normalising the data so the thing you search for is a column of its own, which is the right answer here.

---

### Remember this

`LIKE '%x%'` finds a substring, not a word, so matching at a word boundary needs either `'x%' OR '% x%'` or a regex with `\b`. A leading `%` makes an index unusable, while a trailing one is a range scan. A delimited list inside a column is the underlying problem, and it costs you indexing, validation and joins all at once.
