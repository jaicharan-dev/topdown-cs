---
id: 7-find-users-with-valid-e-mails
title: "1517. Find Users With Valid E-Mails"
description: "Anchors, character classes, and the dot that matches anything until you escape it"
sidebar_position: 7
sidebar_class_name: sidebar-easy
---

<span className="badge badge--success margin-bottom--md">Easy</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">String Functions</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">REGEXP</span>

**Background:** [sargability](../0-essentials/6-sargability.md) · [how indexes work](../../dbms-essential/17-database-indexes-internal-data-structures.md) · [when not to index](../../dbms-additional/20-when-not-to-index.md)

> **Problem Statement:** `Users` has `user_id`, `name` and `mail`. Find the users with a **valid email**, meaning a prefix followed by the domain `@leetcode.com`. The prefix **starts with a letter** and may then contain letters, digits, underscore `_`, period `.` and dash `-`.

```text
Input:                                       Valid?
+----+-----------+-------------------------+
| id | name      | mail                    |
+----+-----------+-------------------------+
| 1  | Winston   | winston@leetcode.com    |  yes
| 2  | Jonathan  | jonathanisgreat         |  no, no domain
| 3  | Annabelle | bella-@leetcode.com     |  yes, dash is allowed
| 4  | Sally     | sally.come@leetcode.com |  yes, period is allowed
| 5  | Marwan    | quarz#2@leetcode.com    |  no, # is not allowed
| 6  | David     | david69@gmail.com       |  no, wrong domain
| 7  | Shapiro   | .shapo@leetcode.com     |  no, starts with a period
+----+-----------+-------------------------+
```

---

### Picture it

A validation rule stated in words, to be stated again as a pattern. `LIKE` cannot do it: the prefix has a rule about its **first** character and a different rule about the rest, with a variable length in between, and `LIKE` has only `%` and `_`.

This is what regular expressions are for, and the rule translates almost phrase by phrase.

---

### How to think about it

Build the pattern from the sentence:

```text
^              start of the string
[A-Za-z]       one letter
[A-Za-z0-9_.-]*  then any number of letters, digits, underscore, period, dash
@leetcode[.]com  then exactly this domain
$              end of the string
```

Put together:

```sql
WHERE mail REGEXP '^[A-Za-z][A-Za-z0-9_.-]*@leetcode[.]com$'
```

Four things in that pattern are each worth more than the problem.

**The anchors `^` and `$` are not optional.** Without them, `REGEXP` matches anywhere in the string, so `.shapo@leetcode.com` would match on the part starting at `shapo` and be wrongly accepted. `^` forces the match to begin at the first character, which is what makes "starts with a letter" enforceable, and `$` stops `winston@leetcode.com.evil.net` from passing. **Most regex validation bugs are a missing anchor**, and both of this problem's trick cases exist to catch one.

**The dot must be escaped.** In a regex `.` means *any character*, so `leetcode.com` would also match `leetcodeXcom`. Writing it as `[.]`, a character class containing only a dot, is the clearest way to say a literal dot; `\\.` does the same and needs attention to how many backslashes survive the SQL string parser. Preferring `[.]` sidesteps that entirely.

**Inside a character class, a dash at the end is literal.** In `[A-Za-z0-9_.-]`, the trailing `-` is a dash rather than a range, because there is nothing after it to form a range with. Putting it in the middle, as `[A-Za-z0-9_-.]`, would try to make a range from `_` to `.` and either error or match the wrong set. **Put a literal dash first or last**, always. Note also that a `.` inside a character class is already literal and needs no escaping.

**`*` and not `+`.** The prefix is one letter followed by *any number* of further characters, including none, so `a@leetcode.com` is valid. `*` means zero or more and `+` means one or more. Here the first letter is already matched separately, so the rest is `*`.

**Case.** MySQL's `REGEXP` follows the column's collation, which is usually case-insensitive, so `[A-Za-z]` is belt and braces and `@LeetCode.com` might also pass. `REGEXP BINARY` forces a case-sensitive match. Worth knowing which you are getting rather than discovering it.

---

### Walking through the example

| mail | where it fails |
|---|---|
| `winston@leetcode.com` | nowhere, **valid** |
| `jonathanisgreat` | no `@leetcode.com`, so the pattern cannot complete before `$` |
| `bella-@leetcode.com` | nowhere; the dash is in the class, **valid** |
| `sally.come@leetcode.com` | nowhere; the period is in the class, **valid** |
| `quarz#2@leetcode.com` | `#` is not in the class, and `$` forbids stopping early |
| `david69@gmail.com` | the domain literal does not match |
| `.shapo@leetcode.com` | the first character is not `[A-Za-z]`, caught by `^` |

Three valid, four not, and the four failures each break a different part of the pattern. Row 5 is specifically an anchor test: without `$`, the engine could match `quarz` and stop, declaring success on a prefix of the string.

---

### The query

```sql
SELECT user_id, name, mail
FROM Users
WHERE mail REGEXP '^[A-Za-z][A-Za-z0-9_.-]*@leetcode[.]com$';
```

---

### What the database actually does

A full scan, running the regex engine against every row. There is no index that can help: a regular expression can match anywhere and in many shapes, and a B-tree only knows sorted order. Even here, where the pattern is anchored at `^` and therefore does describe a prefix, no mainstream engine is clever enough to turn it into an index range scan.

So **regex matching is always linear in the table**, and the practical consequences are worth stating:

- Validate on the way **in**, not on the way out. A `CHECK` constraint on the column rejects a bad address at insert time, and then no query ever has to ask. The alternative is every reader re-validating forever, which is the same argument as the default price in [Product Price at a Given Date](../5-advanced-select-and-joins/5-product-price-at-a-given-date.md) and the title casing in [Fix Names in a Table](../7-string-functions/1-fix-names-in-a-table.md).
- If you must query it, pair the regex with an indexed condition that narrows the rows first. The optimiser will apply the cheap filter and run the regex only on survivors.

A closing caveat about this specific task, since it comes up in real work. **This pattern is not an email validator**, it is this problem's rule. Real addresses permit quoted local parts, plus-addressing, internationalised domains and a great deal more; the RFC 5322 grammar is notoriously large, and the regexes claiming to implement it are famously unreadable and still wrong at the edges. The practical answer in production is to check for an `@` with something either side, and then **send a confirmation email**, because the only reliable test of whether an address works is whether mail arrives.

---

### Remember this

Anchor with `^` and `$` or the pattern matches a fragment and accepts rubbish around it. Escape the dot, or write `[.]`, because a bare `.` matches any character. Put a literal dash first or last in a character class so it is not read as a range. A regex cannot use an index, so validate on write rather than on read.
