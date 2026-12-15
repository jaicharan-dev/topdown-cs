---
id: 3-double-entry-ledgers
title: "Double-Entry Ledgers"
description: "A balance column lets a bug create money out of nothing, and the fix is six hundred years old: record movements as paired entries that sum to zero and derive the balance from them"

sidebar_position: 3
sidebar_class_name: sidebar-hard
---

<span className="badge badge--danger margin-bottom--md">Hard</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Schema Patterns</span>

> **Interview Question:** "Why not just keep a balance column and update it? What is double-entry bookkeeping and what does it give you in a database? If a user's balance is wrong, how would you find out when it went wrong?"

---

### Picture it

A wallet. Users have money, they send it to each other. The obvious schema:

```sql
CREATE TABLE users (
  id       BIGINT PRIMARY KEY,
  balance  BIGINT NOT NULL   -- paise
);
```

A transfer is two updates in a transaction:

```sql
BEGIN;
UPDATE users SET balance = balance - 5000 WHERE id = 1;
UPDATE users SET balance = balance + 5000 WHERE id = 2;
COMMIT;
```

This is atomic. Both happen or neither does. It looks correct, and a lot of interview answers stop here.

Now ask a different question. It is Tuesday, a user says their balance is wrong by 200 rupees, and they are right. **When did it go wrong, and why?**

You cannot answer. The table holds a number. It does not hold how the number got there. Every update overwrote the evidence.

And a worse version: suppose a bug ran the second `UPDATE` without the first. The transaction committed happily. Two hundred rupees now exist that did not exist before. Nothing in the schema was violated, because the schema never said money is conserved. It just said each user has a number.

### The proper terms

#### Entries, not balances

A **ledger** stores movements rather than totals. Each movement is a row saying an amount moved into or out of an account at a time, and nothing is ever updated or deleted.

```sql
CREATE TABLE ledger_entries (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  transaction_id BIGINT NOT NULL REFERENCES ledger_transactions(id),
  account_id    BIGINT NOT NULL REFERENCES accounts(id),
  -- Signed minor units. Negative is money leaving this account.
  amount_minor  BIGINT NOT NULL,
  currency      CHAR(3) NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

A transfer of 50 rupees from account 1 to account 2 is two rows:

```
transaction_id  account_id  amount_minor
1               1           -5000
1               2           +5000
```

#### The invariant that does the work

**Every transaction's entries sum to zero.**

That single rule is what the balance column could not express. Money is never created, only moved, because creating it would require a transaction whose entries do not balance, and that is a thing you can check:

```sql
SELECT transaction_id, SUM(amount_minor) AS imbalance
FROM ledger_entries
GROUP BY transaction_id
HAVING SUM(amount_minor) <> 0;
```

Zero rows means no money has been conjured anywhere in the system's history. One row tells you the transaction id, which tells you the time and the code path.

This is why the technique has survived since the fifteenth century. It is not about having two columns called debit and credit. It is about an error being arithmetically visible instead of invisible.

#### Accounts are not users

The first real surprise when you build this. Where does money come from when a user tops up with a card?

The entries must sum to zero, so you cannot write a single `+5000` to the user. Something must be `-5000`. That something is not another user. It is an account representing the outside world.

```
transaction_id  account              amount_minor
7               card_settlement      -10000
7               user:42:cash         +10000
```

So you need a chart of accounts, and most of the interesting ones do not belong to any user:

- `user:42:cash`, money the user can spend
- `user:42:held`, money reserved against a pending order
- `card_settlement`, money owed to you by the payment processor
- `platform:fees`, your revenue
- `platform:promotions`, money you gave away in discounts

Some of these are **liability** accounts, where a positive balance means you owe somebody. Some are **asset** accounts. Classical bookkeeping gives them signs and names; in a schema you mostly need a type column and consistency.

The moment this clicks is the moment a promotional credit stops being a special case. Giving a user 100 rupees of credit is a normal transaction with `platform:promotions` on the other side, and your promotional spend is now a balance you can query rather than a number somebody assembles in a spreadsheet.

#### A balance is a query

```sql
SELECT SUM(amount_minor) AS balance
FROM ledger_entries
WHERE account_id = $1;
```

That is the definition. It is correct by construction, because it is derived from the same rows the invariant checks.

It is also, eventually, too slow. An account with ten million entries should not be summing all of them to render a screen. The fix is covered on the derived values page, and in short it is a periodic snapshot plus the entries since:

```sql
CREATE TABLE account_balances (
  account_id     BIGINT PRIMARY KEY REFERENCES accounts(id),
  balance_minor  BIGINT NOT NULL,
  -- The watermark: every entry up to here is already included.
  through_entry_id BIGINT NOT NULL
);
```

Reading becomes the snapshot plus a short tail. The important property is that the cache is **provable**: recompute from the entries and compare. The ledger stays the source of truth and the cache is an optimisation you can verify, rather than the truth itself with no way to check it.

#### Nothing is ever updated

Entries are immutable. There is no `UPDATE ledger_entries` and no `DELETE`. A mistake is corrected by writing a **reversal**: a new transaction with the opposite entries.

```
transaction_id  account         amount_minor   note
19              user:42:cash    -5000          original, wrong
19              user:9:cash     +5000
20              user:9:cash     -5000          reversal of 19
20              user:42:cash    +5000
```

The balance ends up right and the history says what happened, which is what an auditor, a support agent and a developer at 2am all need. Deleting the original would make the balance right and the history a lie.

This also means append-only writes, which happen to be the cheapest thing a database does.

#### Idempotency

Payments get retried. The network drops a response, the client sends the request again, and you must not move the money twice.

Put the caller's idempotency key on the transaction with a unique constraint:

```sql
CREATE TABLE ledger_transactions (
  id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  idempotency_key TEXT NOT NULL UNIQUE,
  kind            TEXT NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

The second attempt violates the unique constraint, you catch it, and you return the result of the first. The database enforces exactly-once rather than the application hoping for it.

### In code

The whole transfer, written as a ledger would:

```sql
BEGIN;

-- Fails on retry, which is the point.
INSERT INTO ledger_transactions (idempotency_key, kind)
VALUES ($1, 'p2p_transfer')
RETURNING id INTO txn_id;

INSERT INTO ledger_entries (transaction_id, account_id, amount_minor, currency)
VALUES
  (txn_id, $sender,   -$amount, 'INR'),
  (txn_id, $receiver, +$amount, 'INR');

-- Overdraft check, against the derived balance rather than a stored one.
-- Raises if the sender has gone negative, which rolls the whole thing back.
DO $$
BEGIN
  IF (SELECT SUM(amount_minor) FROM ledger_entries
      WHERE account_id = $sender) < 0 THEN
    RAISE EXCEPTION 'insufficient funds';
  END IF;
END $$;

COMMIT;
```

And the two checks worth running on a schedule forever:

```sql
-- 1. No transaction creates or destroys money.
SELECT transaction_id FROM ledger_entries
GROUP BY transaction_id HAVING SUM(amount_minor) <> 0;

-- 2. The whole system nets to zero, per currency.
SELECT currency, SUM(amount_minor) FROM ledger_entries
GROUP BY currency HAVING SUM(amount_minor) <> 0;
```

### What they ask next

**"Is this not a lot of rows?"** Yes. Two or more per movement, forever. That is the cost, and it is why ledger tables are partitioned by time and old partitions move to cheaper storage. You are buying auditability with disk, which is usually the right way round.

**"Where does the overdraft check race?"** Between reading the balance and committing. Under read committed, two concurrent transfers can both see a sufficient balance. The fixes are a lock on the account row, a serializable isolation level, or a balance snapshot row updated with a conditional write so one of them fails. This is the contention question rather than the ledger question, but it is where ledger implementations most often go wrong.

**"Do I need debits and credits as separate columns?"** No. A signed amount carries the same information and makes `SUM` the natural operation. Accountants prefer two columns because the convention predates negative numbers being comfortable. Either works as long as you are consistent.

**"What about multiple currencies?"** The entries sum to zero per currency, not across them. A currency exchange is two transactions, or one transaction with a conversion account in the middle, so the rupee side balances and the dollar side balances.

### Say this in the interview

*"I would not store a balance. I would store entries, where every movement of money is at least two rows that sum to zero, and the balance is the sum of the entries for an account.*

*"The reason is that a balance column can be wrong with nothing in the schema to notice. If a bug credits someone without debiting anybody, the row is valid and money has appeared. With paired entries that same bug produces a transaction whose entries do not sum to zero, and that is a query I can run every five minutes against the whole table. It also means history survives: when a user says their balance is wrong, I can show them every movement that produced it, rather than a number with no provenance.*

*"Two things usually surprise people building it. The accounts are not all users, because the other side of a top-up is the payment processor and the other side of a promotion is your marketing budget. And nothing is ever updated or deleted: a mistake becomes a reversing transaction, so the balance ends up right and the history still says what happened. If summing gets slow I add a snapshot row with a watermark, but the entries stay the source of truth so I can always recompute and prove the snapshot right."*
