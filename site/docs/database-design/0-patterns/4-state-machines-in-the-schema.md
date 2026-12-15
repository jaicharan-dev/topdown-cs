---
id: 4-state-machines-in-the-schema
title: "State Machines in the Schema"
description: "A status column is a state machine with the rules left out, and the rules are what stop an order being cancelled and delivered at the same time"

sidebar_position: 4
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Schema Patterns</span>

> **Interview Question:** "How do you model an order's lifecycle? Where do you enforce that a cancelled order cannot be shipped? What happens when two requests try to change the status at the same time?"

---

### Picture it

An order goes `placed`, `confirmed`, `preparing`, `out_for_delivery`, `delivered`. It can be cancelled, but only before it is out for delivery.

So you add a column:

```sql
status TEXT NOT NULL   -- 'placed' | 'confirmed' | ... | 'cancelled'
```

and the application sets it. Somewhere in the delivery service:

```python
order.status = "delivered"
order.save()
```

and somewhere in the cancellation endpoint:

```python
if order.status in ("placed", "confirmed", "preparing"):
    order.status = "cancelled"
    order.save()
```

Two things are now true. The rules about which transitions are legal live in application code, in several places, and each place has its own copy. And the check in the second snippet reads the status, decides, then writes, with a gap in the middle where the delivery service can write `delivered`.

A customer cancels at the same moment the driver marks delivery. Both reads see `preparing`. Both writes succeed. The last one wins and the other is silently lost. You have an order that was cancelled and delivered, or delivered and refunded, depending on the ordering.

### The proper terms

#### A state machine has three parts

States, transitions, and the rule that a transition is only legal from certain states. A status column gives you the first and nothing else.

Writing the machine down explicitly, even just as a comment, is the step most schemas skip:

```
placed ──────► confirmed ──────► preparing ──────► out_for_delivery ──────► delivered
   │               │                 │
   └───────────────┴─────────────────┴──────────► cancelled
```

Note what the diagram says that prose does not: there is no arrow from `out_for_delivery` to `cancelled`, and none from `delivered` to anywhere. `delivered` and `cancelled` are terminal.

#### Where to enforce it

Four options, in increasing order of how much the database knows.

**1. In application code.** Where most systems start. Fast to write and the rules scatter immediately, because the cancellation path, the admin tool, the support script and the nightly job each need their own copy, and one of them will be wrong.

**2. A `CHECK` constraint on the values.** Stops a typo becoming a new state, which is worth having, but says nothing about transitions.

```sql
status TEXT NOT NULL CHECK (status IN
  ('placed','confirmed','preparing','out_for_delivery','delivered','cancelled'))
```

**3. A transitions table.** The legal edges become data:

```sql
CREATE TABLE order_transitions (
  from_status TEXT NOT NULL,
  to_status   TEXT NOT NULL,
  PRIMARY KEY (from_status, to_status)
);

INSERT INTO order_transitions VALUES
  ('placed','confirmed'), ('placed','cancelled'),
  ('confirmed','preparing'), ('confirmed','cancelled'),
  ('preparing','out_for_delivery'), ('preparing','cancelled'),
  ('out_for_delivery','delivered');
```

Now the machine is queryable, one definition serves every code path, and adding a state is an insert rather than a deploy. A trigger or a join in the update enforces it.

**4. The conditional update.** This is the one that fixes the race, and it is covered below. The others are about correctness of the rules; this is about correctness under concurrency.

#### The conditional update

Do not read, decide, then write. Put the decision in the `WHERE` clause so the database makes it atomically:

```sql
UPDATE orders
SET    status = 'cancelled',
       cancelled_at = now()
WHERE  id = $1
  AND  status IN ('placed', 'confirmed', 'preparing');
```

Then check how many rows were affected.

- **One row:** the transition happened, and it happened from a legal state.
- **Zero rows:** either the order does not exist, or it was not in a cancellable state. Either way you did not cancel it, and you know that for certain rather than having guessed a moment ago.

The read and the decision are now a single statement, so there is no window for the delivery service to slip into. Whichever update runs first wins, and the second one updates zero rows and returns an honest failure.

This is optimistic concurrency, and it costs nothing. No explicit lock, no extra round trip, and one statement instead of two.

#### Versions, when the state is not enough

Sometimes the transition depends on more than the status. Add a version that every write increments:

```sql
UPDATE orders
SET    status = 'confirmed', version = version + 1
WHERE  id = $1 AND version = $2;
```

Zero rows means somebody else changed the row since you read it, so your decision was based on stale data. Re-read and decide again.

#### The status column is not the history

A status column tells you where the order is. It does not tell you when it got there, how long it sat in `preparing`, or who cancelled it. Those are the questions operations people actually ask.

So keep both: the current status for querying, and an append-only log of transitions for history.

```sql
CREATE TABLE order_status_history (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id    BIGINT NOT NULL REFERENCES orders(id),
  from_status TEXT,                      -- null for the first
  to_status   TEXT NOT NULL,
  actor       TEXT,                      -- who or what caused it
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

The current status is then a denormalisation of the last row, which is exactly the derived value trade: fast to read, and needs to be kept honest.

"How long does an order spend in preparing" becomes a query over the history rather than a metrics pipeline somebody has to build separately.

#### Terminal states should be hard to leave

If `delivered` and `cancelled` are final, say so where it cannot be bypassed:

```sql
CREATE OR REPLACE FUNCTION no_leaving_terminal() RETURNS TRIGGER AS $$
BEGIN
  IF OLD.status IN ('delivered','cancelled')
     AND NEW.status <> OLD.status THEN
    RAISE EXCEPTION 'order % is already %', OLD.id, OLD.status;
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

CREATE TRIGGER orders_terminal
BEFORE UPDATE ON orders
FOR EACH ROW EXECUTE FUNCTION no_leaving_terminal();
```

A support script with direct database access now cannot un-deliver an order by accident, and that script is usually what does it.

### In code

The cancellation endpoint, done properly:

```python
def cancel_order(order_id: int, actor: str) -> bool:
    with db.transaction():
        # The decision is in the WHERE clause, so there is no window
        # between checking and writing.
        rows = db.execute(
            """
            UPDATE orders
            SET    status = 'cancelled', cancelled_at = now()
            WHERE  id = %s
              AND  status IN ('placed','confirmed','preparing')
            """,
            [order_id],
        ).rowcount

        if rows == 0:
            # Not an error we can fix by retrying: the order is already
            # out for delivery, delivered, or gone.
            return False

        db.execute(
            """
            INSERT INTO order_status_history
                   (order_id, to_status, actor)
            VALUES (%s, 'cancelled', %s)
            """,
            [order_id, actor],
        )
        return True
```

And the same idea with the transitions table doing the checking:

```sql
UPDATE orders o
SET    status = $2
FROM   order_transitions t
WHERE  o.id = $1
  AND  t.from_status = o.status
  AND  t.to_status   = $2;
```

Zero rows means the transition is not in the table, so it was never legal from where this order currently is.

### What they ask next

**"Enum type or text with a check?"** A native enum is compact and self-documenting, but adding a value is a schema change and removing one is worse. Text with a check constraint, or a small lookup table, is easier to evolve. Either beats an untyped text column.

**"Should I store the status as an integer?"** Only if you enjoy reading `status = 4` in production logs at 3am. The storage saving is negligible next to the readability.

**"What about states that are not linear?"** The transitions table handles that without changing. A payment that can go `pending` to `authorised` to `captured`, or `pending` to `failed` to `pending` on retry, is just more rows.

**"Where does this interact with the outbox?"** Transitions usually need to tell somebody: notify the customer, release inventory, trigger a refund. Writing that intent into an outbox table in the same transaction as the status change is how you avoid a state change that commits while its side effect is lost.

### Say this in the interview

*"I treat the lifecycle as a real state machine rather than a free text column. The states get a check constraint or a lookup table, and the legal transitions go in a transitions table so there is one definition instead of a copy in every code path that touches an order.*

*"The part that matters most is how the transition is written. I never read the status, decide in application code, then write. I put the decision in the `WHERE` clause: update to cancelled where the status is one of the cancellable ones, then look at the row count. One row means it happened; zero means it was not in a legal state and I can say that honestly. That removes the window where a cancellation and a delivery both read `preparing` and both succeed, which is the classic way an order ends up cancelled and delivered.*

*"I also keep an append-only history of transitions alongside the current status, because the current status cannot answer how long something sat in preparing, or who cancelled it, and those are the questions that actually get asked."*
