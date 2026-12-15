---
id: 6-the-outbox-pattern
title: "The Outbox Pattern"
description: "You cannot commit a database transaction and publish a message atomically, so stop trying: write the message into the same transaction as a row, and let something else deliver it"

sidebar_position: 6
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Schema Patterns</span>

> **Interview Question:** "An order is placed. You need to save it and publish an `order_placed` event. What goes wrong if you do both, and how do you fix it without a distributed transaction?"

---

### Picture it

```python
with db.transaction():
    order = create_order(cart)
kafka.publish("order_placed", order.id)
```

Two systems, two writes, and no way to make them one operation. Whatever order you choose, there is a failure that leaves them disagreeing.

**Commit first, then publish.** The process dies between the two lines. The order exists, the warehouse never hears about it, and the customer waits for a parcel nobody is picking.

**Publish first, then commit.** The transaction rolls back after the message is out. The warehouse ships an order that does not exist.

Moving the publish inside the transaction block changes nothing, because the message broker is not part of the transaction. A rollback does not unsend a message.

This is the **dual write problem**. It is not a bug in your code; it is what happens when one logical operation spans two systems that cannot agree on a commit.

### The proper terms

#### Make it one write

The only reliable fix is to stop writing to two systems. Write the intent to send a message into the same database, in the same transaction, as the data it describes.

```sql
CREATE TABLE outbox (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  aggregate_type TEXT NOT NULL,          -- 'order'
  aggregate_id  BIGINT NOT NULL,         -- 1042
  event_type    TEXT NOT NULL,           -- 'order_placed'
  payload       JSONB NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  published_at  TIMESTAMPTZ               -- null until delivered
);
```

Now the write is atomic, because it is one transaction in one database:

```sql
BEGIN;
INSERT INTO orders (...) VALUES (...) RETURNING id;
INSERT INTO outbox (aggregate_type, aggregate_id, event_type, payload)
VALUES ('order', $order_id, 'order_placed', $payload);
COMMIT;
```

Either both rows exist or neither does. There is no state where the order was placed and the intent to tell anybody was lost.

#### A relay does the delivery

A separate process reads unpublished rows, publishes them, and marks them done.

```sql
-- Claim a batch. FOR UPDATE SKIP LOCKED lets several relay workers
-- run at once without handing the same row to two of them.
SELECT id, event_type, payload
FROM   outbox
WHERE  published_at IS NULL
ORDER  BY id
LIMIT  100
FOR UPDATE SKIP LOCKED;

-- ... publish each one ...

UPDATE outbox SET published_at = now() WHERE id = ANY($1);
```

`SKIP LOCKED` is what makes this scale horizontally. Without it a second worker blocks on the rows the first has locked; with it, it steps over them and takes the next hundred.

The relay can also be change data capture: a tool reading the database's replication log, noticing inserts into `outbox`, and publishing them. Same pattern, no polling, more moving parts.

#### At least once, never exactly once

The relay publishes, then marks the row. If it dies in between, the next run publishes again. You can reverse the order and get at-most-once instead, losing messages rather than duplicating them, which is almost always worse.

So the guarantee is **at least once**, and consumers must be idempotent. That is not a flaw in the pattern. It is the honest ceiling: exactly-once delivery across a network is not available, and any system claiming it is doing deduplication somewhere.

Give each event a stable id and have the consumer record what it has processed:

```sql
CREATE TABLE processed_events (
  event_id     BIGINT PRIMARY KEY,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

The second delivery hits the primary key, the consumer recognises a duplicate, and nothing happens twice. The unique constraint is doing the deduplication, which means it is enforced rather than attempted.

#### Ordering

Rows come out in `id` order, so events are ordered per table. They are not ordered per aggregate once several relay workers run in parallel, because worker two can finish before worker one.

If order within an aggregate matters, and for a state machine it usually does, either keep one worker, or partition work by `aggregate_id` so all events for one order go to the same worker, or carry a sequence number in the payload and let the consumer reorder.

#### Keeping the table small

An outbox grows forever if nothing deletes from it. Published rows are rubbish after a short retention window:

```sql
DELETE FROM outbox
WHERE published_at IS NOT NULL
  AND published_at < now() - interval '7 days';
```

And the index that matters is a partial one, because the only query is for unpublished rows:

```sql
CREATE INDEX outbox_unpublished ON outbox (id) WHERE published_at IS NULL;
```

That index stays tiny no matter how large the table grows, because it only contains the backlog. A full index on `published_at` would grow with the table and be mostly dead weight.

#### When not to use it

If the side effect can be derived later by reading the data, you may not need an event at all. A nightly report can query the orders table. The outbox is for things that must happen as a consequence of a change and cannot be reconstructed by looking at the current state: sending an email, charging a card, telling another service.

And if you only need the side effect inside the same database, just do it in the transaction.

### In code

Writer and relay, end to end:

```python
def place_order(cart) -> int:
    with db.transaction():
        order_id = db.execute(
            "INSERT INTO orders (user_id, total_minor) VALUES (%s, %s) "
            "RETURNING id",
            [cart.user_id, cart.total_minor],
        ).scalar()

        # Same transaction. If the order rolls back, so does the intent
        # to announce it.
        db.execute(
            """
            INSERT INTO outbox
                   (aggregate_type, aggregate_id, event_type, payload)
            VALUES ('order', %s, 'order_placed', %s)
            """,
            [order_id, json.dumps({"order_id": order_id})],
        )
        return order_id


def relay_once(batch: int = 100) -> int:
    with db.transaction():
        rows = db.execute(
            """
            SELECT id, event_type, payload
            FROM   outbox
            WHERE  published_at IS NULL
            ORDER  BY id
            LIMIT  %s
            FOR UPDATE SKIP LOCKED
            """,
            [batch],
        ).fetchall()

        for row in rows:
            # If this throws, the transaction rolls back and the rows
            # stay unpublished. Redelivery is fine; consumers dedupe.
            broker.publish(row.event_type, row.payload, key=row.id)

        if rows:
            db.execute(
                "UPDATE outbox SET published_at = now() WHERE id = ANY(%s)",
                [[r.id for r in rows]],
            )
        return len(rows)
```

### What they ask next

**"Why not two-phase commit?"** It exists and it works, and it needs every participant to support it, holds locks across the whole protocol, and blocks indefinitely if the coordinator dies at the wrong moment. Most message brokers do not support it. The outbox gets a weaker guarantee that is good enough, with none of that.

**"Is the relay a single point of failure?"** It is a point of delay, not of loss. If it stops, rows accumulate and nothing is lost; when it comes back it catches up. Monitor the age of the oldest unpublished row, which is the one number that tells you the pipeline is healthy.

**"Does this slow down writes?"** One extra insert into a narrow append-only table. Negligible next to what you were already doing, and strictly cheaper than a network call to a broker inside the request.

**"Can the payload be the whole row?"** It can, and it is often better than an id. An id forces the consumer to read back, which races with later updates: by the time it reads, the order may have changed. A self-contained payload describes the moment the event happened.

### Say this in the interview

*"The problem is that saving the order and publishing the event are two systems, so there is no commit that covers both. If I publish after committing, a crash in between loses the event. If I publish before, a rollback leaves an event for an order that does not exist.*

*"So I stop writing to two systems. The event goes into an outbox table in the same transaction as the order, which makes it one atomic write. A separate relay polls for unpublished rows, publishes them, and marks them done, using `FOR UPDATE SKIP LOCKED` so several workers can run without handing the same row to two of them.*

*"That gives at-least-once delivery, not exactly-once, because the relay can publish and then die before marking the row. I treat that as the honest ceiling rather than a defect: consumers deduplicate on an event id with a unique constraint, so a redelivery is a no-op. I would also index the unpublished rows partially, so the index stays small as the table grows, and delete published rows after a short retention."*
