---
id: 1-surrogate-and-natural-keys
title: "Surrogate vs Natural Keys"
description: "Every table needs a primary key and the choice is almost never discussed, which is how a schema ends up with an email address as a key and no way to let anybody change their email"

sidebar_position: 1
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Schema Patterns</span>

> **Interview Question:** "Would you use an auto-increment integer or a UUID as your primary key? What is a natural key and when would you pick one? Why do people say random UUIDs are bad for a clustered index?"

---

### Picture it

You are designing a `users` table. Every user has an email address, and email addresses are unique. So you make `email` the primary key. It is real data, it is already unique, and you have saved yourself a column.

Six months later somebody wants to change their email address.

Now you discover what a primary key really is. It is not just a unique constraint. It is the value every other table wrote down to point at this row. Orders reference it. Sessions reference it. Audit records written two years ago reference it. Changing one email means rewriting every one of those, in one transaction, and hoping nothing else kept a copy.

The question behind this interview question is not integer versus UUID. It is whether the key is allowed to change, and who else is holding it.

### The proper terms

#### A natural key comes from the data

A **natural key** is a column, or set of columns, that already exists in the business domain and happens to identify the row. An ISBN for a book. A country code. An email address. A combination of `(order_id, line_number)`.

The appeal is obvious: no extra column, and the key is meaningful when you read it. A row in `order_lines` with the key `(1042, 3)` tells you something. A row with the key `88371` tells you nothing.

#### A surrogate key is invented

A **surrogate key** is a value the database makes up, with no meaning outside the table. An auto-increment integer, a UUID, a ULID. It identifies the row and nothing else.

The appeal is different: it cannot change, because it never meant anything in the first place. Nobody is going to come back and ask you to correct a surrogate key, because there is nothing in it to be wrong.

#### The real rule

Pick a surrogate key when the natural candidate can change, or when you are not certain it cannot.

That certainty is harder than it looks. Most of the classic natural keys have failed somewhere:

- Email addresses change.
- Phone numbers get reassigned.
- Social security numbers are reissued, and some people have two.
- ISBNs have been reused by publishers in error.
- Country codes change when countries do.

What survives is mostly the stuff with a standards body behind it and a rule that values are never reused, and even then you are betting on somebody else's governance.

#### Keep the natural key anyway

This is the part people drop. Choosing a surrogate primary key is not a reason to stop enforcing the natural one.

```sql
CREATE TABLE users (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email         TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT users_email_unique UNIQUE (email)
);
```

The surrogate is what other tables point at. The unique constraint on `email` is what stops two accounts sharing an address. Drop the second one and you have bought flexibility by giving up correctness, which is not the trade anybody meant to make.

#### Integer or UUID

Once you have decided on a surrogate, there is a second decision, and this is where the clustered index argument comes in.

An auto-increment integer is sequential. Every insert goes at the right-hand edge of the B+ tree. The pages you are writing to are the pages already in memory, so inserts are cheap and the tree stays dense.

A random UUID, version 4, is not sequential. Each insert lands in a random leaf. With a table bigger than memory, that means a page read before nearly every write, and the pages fill unevenly so the tree grows larger than it needs to be. On a clustered index, which is to say InnoDB's primary key or SQL Server's clustered index, the whole row lives in that leaf, so you are scattering the table itself.

There are three usual answers:

1. **Keep the integer.** Fine for a single database. Stops working the moment two systems need to generate ids without talking to each other.
2. **Use a sequential UUID.** UUIDv7, ULID and similar formats put a timestamp in the high bits, so values sort roughly by creation time and inserts go back to the right-hand edge. You keep global uniqueness and lose most of the write penalty.
3. **Keep an integer primary key and add a separate public id.** The integer is internal and clusters well; a UUID column with a unique index is what appears in URLs and APIs.

#### The enumeration problem

There is a security reason people reach for UUIDs that has nothing to do with distribution. If your order URLs are `/orders/1041` and `/orders/1042`, anybody can walk the whole table by counting, and they can tell how many orders you took last month by signing up twice and subtracting.

A UUID in the URL stops the counting. It is not an access control, and it does not replace checking that this user owns this order, but it removes an easy source of leakage.

#### Composite keys

A join table does not always need a surrogate. For `group_members`, the pair `(group_id, user_id)` is unique, cannot change, and is what every query filters on:

```sql
CREATE TABLE group_members (
  group_id   BIGINT NOT NULL REFERENCES groups(id),
  user_id    BIGINT NOT NULL REFERENCES users(id),
  role       TEXT   NOT NULL,
  joined_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (group_id, user_id)
);
```

Adding an `id` column here gives you nothing and costs an index. The exception is when something else needs to reference a membership row, at which point you want one short value to point at rather than two.

Column order in a composite primary key is a real decision, because it is also the index order. `(group_id, user_id)` serves "who is in this group" efficiently. "Which groups is this user in" would need its own index.

### In code

The same table, three ways, so the trade is visible.

```sql
-- 1. Natural key. Compact and readable, until an email changes.
CREATE TABLE users_natural (
  email      TEXT PRIMARY KEY,
  name       TEXT NOT NULL
);

-- 2. Surrogate integer, natural key still enforced. The common default.
CREATE TABLE users_surrogate (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email      TEXT NOT NULL UNIQUE,
  name       TEXT NOT NULL
);

-- 3. Internal integer, external UUID. Clusters well, safe in URLs.
CREATE TABLE users_both (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  public_id  UUID NOT NULL DEFAULT gen_random_uuid() UNIQUE,
  email      TEXT NOT NULL UNIQUE,
  name       TEXT NOT NULL
);
```

And the insert pattern that makes random UUIDs expensive, written out:

```sql
-- Sequential: every insert touches the same hot leaf page.
INSERT INTO events_seq (id, payload) VALUES (DEFAULT, '...');

-- Random UUID: this insert's leaf page is almost certainly not cached,
-- so the write waits on a read first. At a billion rows that read is
-- the cost of the insert.
INSERT INTO events_uuid (id, payload) VALUES (gen_random_uuid(), '...');
```

### What they ask next

**"Why not just use the row's physical location as the key?"** Because it moves. A vacuum, a page split or a table rewrite relocates rows, and anything that stored the old location is now pointing at something else or nothing.

**"Can a primary key be nullable?"** No, by definition. This is one practical argument against some natural keys: a column that is genuinely optional for some rows cannot be the key, and discovering that late is painful.

**"What about a composite key on a large table?"** Every secondary index carries a copy of the primary key, so a wide primary key makes every other index wider. One `BIGINT` is 8 bytes, a UUID is 16, and `(TEXT, TEXT, DATE)` could be a hundred. Multiply by the number of indexes and the number of rows.

**"Is a UUID primary key always wrong?"** No. On a table that is mostly read by key, or that is sharded across machines that cannot coordinate, it is right. The penalty is specifically on insert-heavy clustered tables larger than memory, which is a real case but not every case.

### Say this in the interview

*"I default to a surrogate key, usually a bigint identity, and I keep a unique constraint on whatever the natural key would have been. The reason is that a primary key is a promise to every other table that this value will not change, and most natural keys turn out to be changeable. Email addresses are the classic one.*

*"Integer versus UUID I treat separately. An integer is sequential, so inserts stay at the right edge of the B+ tree and the pages are already hot. A random v4 UUID scatters inserts across the whole index, which on a clustered table means a page read before most writes once the table is bigger than memory. If I need global uniqueness I reach for UUIDv7 or ULID, which are time-ordered, so I get the distribution without the write amplification. If the only reason is that I do not want sequential ids in URLs, I keep the integer internally and add a UUID column for the outside world."*
