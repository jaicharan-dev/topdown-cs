---
id: 3-delete-duplicate-emails
title: "196. Delete Duplicate Emails"
description: "The first statement that changes data, and MySQL's rule against reading the table you write"
sidebar_position: 3
sidebar_class_name: sidebar-easy
---

<span className="badge badge--success margin-bottom--md">Easy</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">String Functions</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">DELETE</span>

**Background:** [primary, unique and foreign keys](../../dbms-essential/2-primary-unique-foreign-key.md) · [what a transaction is](../../dbms-essential/1-what-is-a-transaction.md)

> **Problem Statement:** `Person` has `id` and `email`. **Delete** all duplicate emails, keeping only the one with the **smallest id** for each address.

```text
Before:                      After:
+----+------------------+    +----+------------------+
| id | email            |    | id | email            |
+----+------------------+    +----+------------------+
| 1  | john@example.com |    | 1  | john@example.com |
| 2  | bob@example.com  |    | 2  | bob@example.com  |
| 3  | john@example.com |    +----+------------------+
+----+------------------+
```

---

### Picture it

A mailing list with the same address entered twice. Keep the oldest entry, which is the one with the smallest id, and remove the rest.

This is the only problem in the fifty that **changes the data**. Everything else has been a question; this is an instruction. The grader checks the table afterwards rather than a result set, so there is nothing to `SELECT`.

---

### How to think about it

The rule: delete a row if another row has the **same email** and a **smaller id**.

That is a self join, and writing it as one gives MySQL's `DELETE` with a join:

```sql
DELETE p1
FROM Person p1
JOIN Person p2
  ON p1.email = p2.email
 AND p1.id > p2.id;
```

`DELETE p1 FROM ...` names which side of the join is being deleted, which is necessary because the join has two. Read it as: delete the row that has a smaller-id twin on the same address.

The condition is `>` and not `!=`. With `!=`, row 1 and row 3 would each see the other as a duplicate and **both** would be deleted, leaving the address absent entirely. The asymmetric comparison is what makes exactly one survive, and it generalises: for n copies, only the smallest id has nothing smaller than it.

**The subquery version and the error it causes.** The natural way to write it:

```sql
DELETE FROM Person
WHERE id NOT IN (SELECT MIN(id) FROM Person GROUP BY email);   -- MySQL error 1093
```

MySQL rejects this: *"You can't specify target table 'Person' for update in FROM clause"*. The restriction exists because the subquery reads the table that the statement is modifying, and the result would depend on how far the delete had progressed. Other engines allow it, because they evaluate the subquery against a consistent snapshot.

The standard workaround is to wrap the subquery one level deeper, which forces MySQL to materialise it into a temporary table first:

```sql
DELETE FROM Person
WHERE id NOT IN (
  SELECT keep_id FROM (
    SELECT MIN(id) AS keep_id FROM Person GROUP BY email
  ) t
);
```

The extra `SELECT` does nothing logically and everything practically. It is worth recognising, because it looks like a mistake when you meet it in someone else's code.

The join form avoids the whole issue and is the one to prefer.

---

### Walking through the example

Pairs where the emails match and the left id is larger:

| p1 | p2 | same email? | p1.id > p2.id? | delete p1? |
|---|---|---|---|---|
| 1 john | 3 john | yes | 1 > 3, no | no |
| 3 john | 1 john | yes | 3 > 1, **yes** | **yes** |
| 2 bob | nothing | | | no |

Row 3 is deleted. Rows 1 and 2 remain.

Bob has no duplicate and so is never paired with anything, which is the inner join protecting the unique rows without being told to.

---

### The query

```sql
DELETE p1
FROM Person p1
JOIN Person p2
  ON p1.email = p2.email
 AND p1.id > p2.id;
```

---

### What the database actually does

A self join on `email` identifying the rows to remove, then the deletion.

A few things are true of a `DELETE` that are not true of a `SELECT`, and they are worth knowing before you run one against something real.

**It is a transaction.** The whole statement succeeds or none of it does. If it fails halfway, the engine rolls back and the table is untouched. That is also your safety net: inside an explicit transaction you can run it, look, and `ROLLBACK` if the count is wrong.

```sql
BEGIN;
DELETE p1 FROM Person p1 JOIN Person p2 ON ...;
-- check the row count, then:
COMMIT;   -- or ROLLBACK;
```

**It takes locks**, on the rows it touches and, depending on the isolation level and the indexes available, on gaps between them. A large delete can block other writers for as long as it runs, which is why deleting millions of rows is normally done in batches with a `LIMIT` rather than in one statement.

**Run the `SELECT` first.** Converting the statement to a `SELECT` and reading the rows it would remove costs nothing and is the single best habit around destructive SQL:

```sql
SELECT p1.* FROM Person p1 JOIN Person p2 ON p1.email = p2.email AND p1.id > p2.id;
```

**The schema should make this impossible.** A `UNIQUE` constraint on `email` would have rejected the duplicate at insert time:

```sql
ALTER TABLE Person ADD CONSTRAINT uq_email UNIQUE (email);
```

You cannot add it until the duplicates are gone, which is the usual order of operations when cleaning a table: deduplicate, then constrain, so it cannot happen again. Doing the first without the second means writing this query again in six months.

---

### Remember this

Deduplicate by deleting rows that have a twin with a smaller id, using `>` rather than `!=`, or every copy deletes every other copy and the row vanishes entirely. MySQL refuses a subquery reading the table being modified, and the fix is an extra level of nesting that forces it to materialise. Run the `SELECT` before the `DELETE`, and add the `UNIQUE` constraint afterwards.
