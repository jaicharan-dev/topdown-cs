---
id: 5-reservations-and-holds
title: "Reservations, Holds and Overselling"
description: "The last item in stock and two people in checkout is the oldest race in commerce, and SELECT then UPDATE loses it every time"

sidebar_position: 5
sidebar_class_name: sidebar-hard
---

<span className="badge badge--danger margin-bottom--md">Hard</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Schema Patterns</span>

> **Interview Question:** "One unit left, two customers checking out. How do you stop both orders succeeding? How long do you hold stock for someone who is still entering their card details, and what releases it if they abandon?"

---

### Picture it

```sql
-- Is there stock?
SELECT quantity FROM inventory WHERE sku_id = 77;   -- returns 1

-- Yes. Take it.
UPDATE inventory SET quantity = quantity - 1 WHERE sku_id = 77;
```

Two customers, one unit. Both `SELECT` statements run before either `UPDATE`. Both see 1. Both proceed. Quantity is now `-1` and you have sold something twice.

Wrapping those two statements in a transaction does not help. Under read committed, which is the default nearly everywhere, both transactions read the committed value 1 and both updates apply. Atomicity means both statements happen together, not that nobody else ran in between.

Now a second problem, which is the one people forget. Even if you take the stock correctly, the customer is about to spend ninety seconds entering card details. If you decrement at checkout you have to put it back when they abandon, and if you decrement at payment you have oversold the moment two people reach the payment page.

So the question is two questions: **how to claim without racing**, and **how to hold without losing the stock forever**.

### The proper terms

#### The claim must be one statement

Never read, decide, write. Put the condition in the `WHERE` clause and let the database decide atomically:

```sql
UPDATE inventory
SET    quantity = quantity - 1
WHERE  sku_id = 77
  AND  quantity >= 1;
```

Check the affected row count. One means you got it. Zero means somebody else did, and you know that for certain. The read and the decision are the same operation, so there is no window.

This is the single most important line on this page. Almost every overselling bug is a `SELECT` and an `UPDATE` where this should have been.

The `quantity >= 1` is doing two jobs: it claims the unit and it enforces the constraint. Back it with the strongest version of that same rule, so no other code path can get it wrong either:

```sql
ALTER TABLE inventory ADD CONSTRAINT quantity_non_negative
  CHECK (quantity >= 0);
```

#### Three ways to make the claim safe

**Conditional update**, as above. Optimistic, no locks held, one round trip. Default choice.

**`SELECT ... FOR UPDATE`.** Take a row lock, then read, then write. Correct, and necessary when the decision needs several reads before the write. The cost is that the lock is held until commit, so concurrent buyers of the same item queue up behind each other, and a slow payment call inside the transaction becomes everyone's problem.

```sql
BEGIN;
SELECT quantity FROM inventory WHERE sku_id = 77 FOR UPDATE;
-- Nobody else can read this row FOR UPDATE until we commit.
UPDATE inventory SET quantity = quantity - 1 WHERE sku_id = 77;
COMMIT;
```

**A row per unit.** Instead of a counter, one row per seat, serial number or ticket. Claiming is updating a specific row from free to held. This is the right model when units are distinguishable, which is the seat booking case: you are not buying "a seat", you are buying seat 14C.

```sql
UPDATE seats
SET    state = 'held', held_by = $1, hold_expires_at = now() + interval '10 minutes'
WHERE  show_id = $2 AND seat_label = '14C' AND state = 'free';
```

#### Separate held from available

The hold problem needs a second number. One column cannot represent both "how many exist" and "how many are still claimable".

```sql
CREATE TABLE inventory (
  sku_id        BIGINT PRIMARY KEY,
  quantity      INT NOT NULL,   -- physically present
  reserved      INT NOT NULL DEFAULT 0,
  CHECK (reserved >= 0),
  CHECK (reserved <= quantity)
);
```

Available is `quantity - reserved`. Checkout increments `reserved`; payment success decrements both; abandonment decrements `reserved` alone.

```sql
-- Reserve at checkout.
UPDATE inventory
SET    reserved = reserved + 1
WHERE  sku_id = $1 AND quantity - reserved >= 1;

-- Convert to a sale on payment.
UPDATE inventory
SET    quantity = quantity - 1, reserved = reserved - 1
WHERE  sku_id = $1 AND reserved >= 1;

-- Release on abandonment or expiry.
UPDATE inventory
SET    reserved = reserved - 1
WHERE  sku_id = $1 AND reserved >= 1;
```

The two check constraints are the safety net. If any code path is wrong, the transaction fails loudly rather than drifting.

#### Holds must expire by data, not by a job

The tempting design is a background job that deletes stale reservations. The problem is that between a hold expiring and the job noticing, the stock is invisible, and if the job stops, stock disappears permanently.

Make the expiry part of the data so a hold is dead the moment it is past, whether or not anything has run:

```sql
CREATE TABLE reservations (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  sku_id      BIGINT NOT NULL REFERENCES inventory(sku_id),
  cart_id     BIGINT NOT NULL,
  quantity    INT    NOT NULL CHECK (quantity > 0),
  expires_at  TIMESTAMPTZ NOT NULL,
  state       TEXT   NOT NULL DEFAULT 'held'
                     CHECK (state IN ('held','confirmed','released'))
);

CREATE INDEX ON reservations (expires_at) WHERE state = 'held';
```

Availability then counts only live holds:

```sql
SELECT i.quantity - COALESCE(SUM(r.quantity), 0) AS available
FROM   inventory i
LEFT JOIN reservations r
       ON r.sku_id = i.sku_id
      AND r.state = 'held'
      AND r.expires_at > now()
WHERE  i.sku_id = $1
GROUP BY i.quantity;
```

An expired hold stops counting immediately. The cleanup job still exists, but now it is housekeeping to keep the table small rather than something correctness depends on. That partial index is what keeps it cheap.

#### Hot rows and how to spread them

A single counter row for a popular item is a contention point: every buyer serialises on the same row, and throughput collapses to one transaction at a time per item.

Two usual answers.

**Split the counter.** Keep N rows per sku and have each request pick one at random. Claiming touches one bucket, so contention drops by a factor of N. Availability is the sum across buckets, and the cost is a buyer occasionally failing on an empty bucket while stock exists elsewhere.

**Admission control.** For a flash sale with a hundred thousand people and a thousand units, do not let a hundred thousand transactions reach the row. Gate upstream with a counter in Redis or a token queue, and let through slightly more than the stock count. The database stays the final arbiter of correctness, but it is defending against a thousand requests rather than a hundred thousand.

The ordering matters: admission control is an optimisation, not a correctness mechanism. The conditional update is still what guarantees you never oversell, because the gate can leak.

### In code

The whole flow, with the parts that must be atomic marked:

```python
def reserve(cart_id: int, sku_id: int, qty: int) -> bool:
    with db.transaction():
        # One statement: availability check and claim together.
        rows = db.execute(
            """
            INSERT INTO reservations (sku_id, cart_id, quantity, expires_at)
            SELECT %s, %s, %s, now() + interval '10 minutes'
            WHERE (
              SELECT i.quantity - COALESCE(SUM(r.quantity), 0)
              FROM   inventory i
              LEFT JOIN reservations r
                     ON r.sku_id = i.sku_id
                    AND r.state = 'held'
                    AND r.expires_at > now()
              WHERE  i.sku_id = %s
              GROUP BY i.quantity
            ) >= %s
            """,
            [sku_id, cart_id, qty, sku_id, qty],
        ).rowcount
        return rows == 1


def confirm(cart_id: int) -> bool:
    with db.transaction():
        # Still conditional: the hold may have expired while they paid.
        rows = db.execute(
            """
            UPDATE reservations
            SET    state = 'confirmed'
            WHERE  cart_id = %s AND state = 'held' AND expires_at > now()
            """,
            [cart_id],
        ).rowcount
        if rows == 0:
            return False      # expired; the customer must start again
        db.execute(
            """
            UPDATE inventory i
            SET    quantity = i.quantity - r.quantity
            FROM   reservations r
            WHERE  r.cart_id = %s AND r.sku_id = i.sku_id
            """,
            [cart_id],
        )
        return True
```

### What they ask next

**"Why not serializable isolation and forget all this?"** It works and it is correct. The cost is that conflicting transactions abort and must be retried by the application, and on a hot row that is a lot of retries. A conditional update gets the same guarantee with no aborts, so serializable is the right reach when the logic is too complex to express in one `WHERE` clause.

**"What if the payment provider confirms after the hold expired?"** It happens, and there is no schema answer. Either you honour it and go short, or you refund. The schema's job is to make it visible: the confirm updated zero rows, so you know you are in that case rather than finding out from a customer.

**"Reserve at add-to-cart or at checkout?"** Checkout, almost always. Reserving at add-to-cart means abandoned carts hold your entire inventory, and people leave things in carts for weeks.

**"Does this need a distributed lock?"** Not for one database. The row is the lock, and it is transactional, which a Redis lock is not: a Redis lock can expire mid-transaction and hand the same unit to two processes.

### Say this in the interview

*"The claim has to be a single statement. Not select the quantity, check it in code, then update, because two requests both read the last unit and both succeed. I write `UPDATE inventory SET quantity = quantity - 1 WHERE sku_id = ? AND quantity >= 1` and look at the row count: one means I got it, zero means somebody else did. I also put a check constraint for non-negative quantity behind it, so a code path I did not write cannot oversell either.*

*"For the hold, I separate reserved from available, because a customer entering card details needs the stock protected without it being sold yet. The expiry goes on the reservation row as a timestamp rather than depending on a cleanup job, so an expired hold stops counting the instant it passes. The job just keeps the table tidy. If the job dies, nothing is oversold and no stock goes missing, which is not true if availability depends on rows having been deleted.*

*"If it is a flash sale, I would add admission control in front so a hundred thousand requests do not all queue on one row, but I would still keep the conditional update, because the gate is an optimisation and the database is what actually guarantees we do not oversell."*
