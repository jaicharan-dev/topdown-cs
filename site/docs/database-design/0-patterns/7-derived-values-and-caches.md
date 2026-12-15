---
id: 7-derived-values-and-caches
title: "Derived Values: Cache It and Prove It"
description: "A total you store is a total that can disagree with the rows it came from, so the question is never whether to cache but how you will know when the cache is wrong"

sidebar_position: 7
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Schema Patterns</span>

> **Interview Question:** "Summing a million ledger entries to show a balance is too slow. Would you store the balance? What goes wrong when you do, and how would you detect it?"

---

### Picture it

A balance is the sum of the entries. That is its definition, and the definition is also a working query:

```sql
SELECT SUM(amount_minor) FROM ledger_entries WHERE account_id = $1;
```

Correct by construction. It cannot drift, because there is nothing to drift from.

At ten million entries it takes two seconds, and it is on the home screen.

So you add a column. `accounts.balance_minor`, updated on every write. The screen is instant.

You have also created something new: **two representations of one fact**. The entries say one thing, the column says another, and nothing in the schema requires them to agree. They will agree for a long time. Then a code path updates entries without the column, or a retry applies twice, or a migration backfills rows, and now they do not, and nobody finds out until a customer does.

The mistake is not caching. Caching is usually right. The mistake is caching without a way to prove the cache correct.

### The proper terms

#### Three places the value can live

**Computed every read.** Always correct. Costs the computation on every read. Right until it is not fast enough.

**Materialised and refreshed.** A materialised view or a summary table rebuilt periodically. Correct as of the last refresh, so the question becomes how stale is acceptable.

**Incrementally maintained.** Updated by the same transaction that changes the underlying rows. Fastest to read, always current, and the one that can silently disagree.

Most real schemas end up with the third for things users look at constantly, and that is fine. It just has to come with the check.

#### Keep the source of truth separate from the cache

The important structural decision: the derived value lives in its own column or table, clearly named, and the underlying rows remain authoritative. You can always recompute. If you ever delete the entries and keep only the balance, the cache has become the truth and there is nothing left to check it against.

```sql
CREATE TABLE account_balances (
  account_id       BIGINT PRIMARY KEY REFERENCES accounts(id),
  balance_minor    BIGINT NOT NULL,
  -- The watermark: everything up to this entry is already counted.
  through_entry_id BIGINT NOT NULL,
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

That `through_entry_id` is what turns a cache into a checkpoint. Reading is the snapshot plus whatever arrived after it:

```sql
SELECT b.balance_minor + COALESCE(SUM(e.amount_minor), 0) AS balance
FROM   account_balances b
LEFT JOIN ledger_entries e
       ON e.account_id = b.account_id
      AND e.id > b.through_entry_id
WHERE  b.account_id = $1
GROUP BY b.balance_minor;
```

The tail is short, so the read is fast. And the snapshot can be rebuilt from the entries at any time, because the watermark says exactly where it was taken. A stale snapshot is not wrong, only slower to read past.

This is better than a plain `balance` column in a specific way: a plain column has no statement about which entries it includes, so there is no way to resume or verify it incrementally. You can only recompute everything and compare.

#### Update it in the same transaction

If you take the incremental route, the cache update and the data change must be one transaction. Two transactions is the dual write problem again, with the same failure: the entry commits, the process dies, the balance is short forever.

```sql
BEGIN;
INSERT INTO ledger_entries (...) VALUES (...) RETURNING id;
UPDATE account_balances
SET    balance_minor = balance_minor + $amount,
       through_entry_id = $new_entry_id
WHERE  account_id = $1;
COMMIT;
```

#### Write the reconciliation before you need it

This is the part that distinguishes a cache you can trust. Write the query that compares the two representations, and run it on a schedule.

```sql
-- Recompute from the source and compare to the cache.
SELECT b.account_id,
       b.balance_minor                      AS cached,
       COALESCE(SUM(e.amount_minor), 0)     AS actual,
       b.balance_minor - COALESCE(SUM(e.amount_minor), 0) AS drift
FROM   account_balances b
LEFT JOIN ledger_entries e ON e.account_id = b.account_id
GROUP BY b.account_id, b.balance_minor
HAVING b.balance_minor <> COALESCE(SUM(e.amount_minor), 0);
```

Zero rows is the expected result, every time, forever. One row is an incident with an account id attached, found by you rather than by a customer.

On a large table, run it over a slice: the accounts that changed today, or a random sample each hour. Full reconciliation nightly, partial continuously.

#### Triggers, and why people avoid them

A trigger keeps the cache current without the application remembering to:

```sql
CREATE OR REPLACE FUNCTION bump_balance() RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO account_balances (account_id, balance_minor, through_entry_id)
  VALUES (NEW.account_id, NEW.amount_minor, NEW.id)
  ON CONFLICT (account_id) DO UPDATE
    SET balance_minor = account_balances.balance_minor + NEW.amount_minor,
        through_entry_id = NEW.id,
        updated_at = now();
  RETURN NEW;
END $$ LANGUAGE plpgsql;

CREATE TRIGGER ledger_entries_balance
AFTER INSERT ON ledger_entries
FOR EACH ROW EXECUTE FUNCTION bump_balance();
```

In favour: no code path can forget, including migrations and manual fixes, which is exactly where application-maintained caches break.

Against: invisible in the application, fires per row so a bulk insert of a million entries does a million updates, and it serialises writers on the balance row. Teams that have been burned by debugging an invisible trigger at 3am often ban them; teams that have been burned by a forgotten code path swear by them.

Either is defensible. What is not defensible is choosing neither and hoping.

#### Materialised views, when staleness is fine

For dashboards and reports, a materialised view is less machinery than any of this:

```sql
CREATE MATERIALIZED VIEW daily_revenue AS
SELECT date_trunc('day', created_at) AS day,
       currency,
       SUM(amount_minor) AS revenue_minor
FROM   payments
WHERE  state = 'captured'
GROUP  BY 1, 2;

REFRESH MATERIALIZED VIEW CONCURRENTLY daily_revenue;
```

It cannot drift, because every refresh recomputes from the source. The only question is how old it is, and that is a number you can display. Reach for this before hand-rolled incremental maintenance whenever the reader can tolerate minutes.

#### Counters are the same problem, smaller

`posts.comment_count`, `users.follower_count`, `videos.view_count`. Same pattern, same drift, and usually treated more casually because being off by one on a comment count is not money.

That is a reasonable judgement, but make it deliberately. Decide the tolerance, then pick the mechanism: an exact count needs the same transaction and the same reconciliation; an approximate one can be a periodic recount, and a very hot one can be buffered in Redis and flushed.

### In code

The decision, as a short checklist:

```
Is the computed version fast enough?
  Yes -> compute it. Nothing to go wrong.
  No  -> can the reader tolerate staleness?
           Yes -> materialised view or summary table on a refresh schedule.
           No  -> incremental, in the same transaction, with:
                    - a watermark so the cache says what it includes
                    - a reconciliation query
                    - that query on a schedule, alerting on any row
```

And the one thing every cached aggregate should ship with:

```sql
-- Run nightly. Alert on any output at all.
SELECT 'account_balances' AS cache, b.account_id AS key,
       b.balance_minor - COALESCE(SUM(e.amount_minor), 0) AS drift
FROM   account_balances b
LEFT JOIN ledger_entries e ON e.account_id = b.account_id
GROUP BY b.account_id, b.balance_minor
HAVING b.balance_minor <> COALESCE(SUM(e.amount_minor), 0);
```

### What they ask next

**"Is this denormalisation?"** Yes, and the normalisation pages are the theory behind it. Storing a derived value is the textbook denormalisation; what this page adds is that the cost is not disk, it is the obligation to keep two things in step and prove it.

**"What about caching in Redis instead?"** Then the cache is in a system with no transactional relationship to the database, so it is the dual write problem again. Workable for tolerant data, bad for balances. A summary table at least commits with the thing it summarises.

**"How do you fix drift when you find it?"** Recompute from the source and overwrite, then find out why. Fixing the number without finding the cause means it comes back, and you will have trained yourself to ignore the alert.

**"Does the watermark have to be an id?"** An id or a timestamp, as long as it is monotonic and the tail query can use an index. Ids are safer: clocks go backwards and two rows can share a timestamp.

### Say this in the interview

*"I start by computing it, because a derived value that is computed cannot be wrong. I only cache when the read is actually too slow, and then I treat the cache as a second representation of a fact that already exists somewhere else.*

*"Concretely, for a balance I keep a snapshot row with the balance and a watermark saying which entry it includes up to, so a read is the snapshot plus the handful of entries after it. The entries stay the source of truth, and the snapshot is rebuildable at any point, which a bare balance column is not because it never says what it includes.*

*"The part I would not skip is the reconciliation query. Before shipping the cache I write the query that recomputes from source and returns any row where the two disagree, and I schedule it. The expected output is zero rows forever, and if it ever returns something I have an account id and a time rather than a customer complaint. Caching a derived value is fine; caching it with no way to detect drift is what turns into a six month old discrepancy nobody can explain."*
