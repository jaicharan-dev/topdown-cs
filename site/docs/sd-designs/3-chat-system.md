---
id: 3-chat-system
title: "Design a Chat System"
description: "A system design interview worked one decision at a time: why polling is both too slow and too expensive at once, why the recipient is never on the machine the sender is talking to, and why the time a message was sent is not an ordering."

sidebar_position: 3
sidebar_class_name: sidebar-hard
---

<span className="badge badge--danger margin-bottom--md">Hard</span>

---

### How to read this page

The design at the bottom is not the answer. The answer is the order the decisions were
made in, and what each one cost.

> **If you are revising the night before**, read Steps 2, 4, 6 and 9, then the final
> design in Step 14. That is the spine: count the connections rather than the requests,
> notice polling cannot be both fast and affordable, notice the recipient is on another
> machine, and notice that timestamps cannot order a conversation.

This is the third system design question here and it introduces the thing the first two
did not have: **a connection that stays open**. Everything in the
[URL shortener](./1-url-shortener) and the [news feed](./2-news-feed) was a request that
arrived, was served and was forgotten. Here the server holds state for every user who is
online, and almost every hard part of this page follows from that one change.

It leans on [polling and WebSockets](../cn-additional/2-polling-websockets),
[queues](../sd-essential/4-queues-and-async) and
[idempotency keys](../cn-additional/5-api-idempotency) rather than repeating them.

---

### Picture it

A hotel with a front desk and a switchboard.

Someone phones for a guest. Two things can be true. **The guest is in their room**, so the
switchboard puts the call straight through, and it can only do that because it knows which
room they are in. Or **the guest is out**, so the desk takes a message, writes it in the
pigeonhole, and hands it over when they come back.

A chat system is exactly that, and the three difficult parts are the three difficult parts
of running the hotel.

**The switchboard has to know where everyone is.** Not approximately. A call put through
to the wrong room is a message that never arrives.

**The desk must take the message before it promises to deliver it.** Writing it down and
then failing to find the guest is recoverable. Promising to pass it on and losing the note
is not.

**Two messages left a minute apart may be written in the book in the wrong order**, if two
different clerks wrote them with two different watches. The guest reads a conversation
that makes no sense.

Here is the product, once:

```text
Sending

  WS -> { "to": 42,
          "text": "on my way",
          "client_id": "a7f3" }

  WS <- { "ack": "a7f3",
          "id": 9087,
          "seq": 118 }

Receiving

  WS <- { "from": 7,
          "text": "on my way",
          "id": 9087,
          "seq": 118 }
```

---

### Step 1: Pin down what we are building

**Send a message** to one person, or to a small group.

**Receive it**, immediately if you are online, when you return if you are not.

**See the state of it**: sent, delivered, read.

Then the questions that change the design:

**How large can a group be?** Small, say up to 500. This matters enormously, and Step 12
is about why: a group of 500 and a group of 500,000 are different products.

**How long are messages kept?** Forever, and readable from any device. This rules out the
design where a message is deleted once delivered, which is otherwise tempting.

**Must messages be ordered?** Yes, within a conversation. Across conversations, nobody can
tell and nobody cares, which turns out to be the cheapest sentence on the page.

**Is it end to end encrypted?** No, and say so, because it changes almost everything about
search, moderation and server-side features. Mention it as a boundary and move on.

Out of scope: voice and video, which are a media problem rather than a messaging one;
search; moderation; and multi-region, which Step 15 says a word about.

---

### Step 2: The numbers, and the one that is new

Take **100 million daily users**, each sending **40 messages** a day.

**Messages.**

```text
100M users x 40 messages
  = 4,000,000,000 a day
  / 100,000 seconds
  = 40,000 messages a second
  x 3 at peak
  = 120,000 a second
```

**Storage**, at about 200 bytes a message with its metadata:

```text
4B messages x 200 bytes
  = 800 GB a day
  x 400 days
  = 320 TB a year
  x 3 replicas
  = about 1 PB
```

Then the quantity the previous two questions never had.

**Concurrent connections.** If a fifth of daily users are online at any moment, that is
**20 million sockets held open at the same time**. A tuned box holds something like
100,000, so:

```text
20,000,000 connections
  / 100,000 per box
  = 200 gateway machines
```

:::decision

Connections are the capacity unit here, not requests per second.

A stateless web tier is sized by throughput: add boxes, put them behind a load balancer,
and any box can serve any request. A gateway tier is sized by **how many sockets fit in
memory**, and a given user's socket lives on exactly one of them. That is the difference
that produces Step 6.

*Cost:* the tier can no longer be treated as interchangeable. Losing a box is not losing
some capacity, it is disconnecting 100,000 specific people.

:::

<Checkpoint id="scope-and-connections" label="What we are building, and why connections are the unit" />

### Step 3: The obvious design, and how far it gets

Chat over ordinary HTTP. The client asks for anything new, on a timer.

```text
GET /messages?since=9087
  -> [] or a few messages
  ... wait 2 seconds, ask again
```

It is a completely ordinary web service. Any server can answer any request, there is no
connection state, it scales by adding boxes, and it works through every proxy and firewall
on earth. For a team chat with a few thousand users it is the correct design and anything
else is showing off.

---

### Step 4, Break #1: polling cannot be both fast and affordable

:::broke

Pick the interval and you have picked which of the two problems you want.

**Two seconds.** The product feels alive, and:

```text
20,000,000 clients
  / 2 second interval
  = 10,000,000 requests
    a second
```

Ten million requests a second to deliver forty thousand messages a second. **Over 99% of
those requests return nothing at all**, and each one still costs a TCP handshake, a TLS
resumption, headers, authentication and a database lookup.

**Thirty seconds.** The load becomes sane and the product dies. A reply that takes half a
minute to appear is not a conversation, and the person typing has no way to know whether
you are ignoring them or the app is.

:::

Long polling, where the server holds the request open until something happens, is the
honest middle and the [CN page](../cn-additional/2-polling-websockets) covers it. It fixes
the latency and keeps one connection per client anyway, which means it has already paid
most of the cost of the real answer while keeping the awkwardness of rebuilding the
request every time the hold times out.

:::decision

A persistent WebSocket per online client.

One connection, held open, messages pushed down it the moment they exist. The 10 million
requests a second become 20 million idle sockets, which cost memory and almost no CPU.

*Cost:* the entire rest of this page. The server now has state, that state is where the
user is, and everything from Step 5 on is the consequence.

:::

---

### Step 5: What a held connection actually costs

Two things worth being concrete about, because "use WebSockets" is where most answers
stop.

**Memory, not CPU.** An idle socket is a file descriptor, a couple of kernel buffers and
whatever your runtime attaches to it. Tens of kilobytes each, so 100,000 connections is a
few gigabytes, and the limit you hit is memory and file descriptors rather than
processing. This is why the gateway tier is sized in connections.

**The connection is a routing fact.** The moment Alice's socket is on gateway 7, the
system has learned something it has to remember, share, and then forget correctly when
she drops. Nothing in the first two designs had that property.

So split the tier in two, which is the decision that makes the rest tractable:

:::decision

A thin **gateway** tier that owns sockets, and a stateless **service** tier that owns
logic.

Gateways do one job: hold connections, authenticate them, and move frames. All the
business logic, storage and fan-out sits behind them on ordinary stateless services that
can be deployed and scaled normally.

*Cost:* an extra hop on every message. In exchange, the part of the system that is
expensive to restart becomes the part that almost never changes, and the part that changes
daily becomes cheap to restart.

:::

---

### Step 6, Break #2: the recipient is never on your machine

:::broke

Alice is connected to gateway 7. Bob is connected to gateway 342.

Alice sends a message to Bob. Gateway 7 has the frame in its hands and **no socket to
deliver it on**. With 200 gateways, the chance the recipient happens to be on the same box
is one in two hundred.

Broadcasting the message to all 200 gateways and letting the one that has Bob deliver it
is the obvious escape, and it means every message is sent 200 times. At 120,000 messages a
second that is 24 million internal sends a second to deliver 120,000.

:::

:::decision

A session registry: user id to gateway, in Redis, consulted on every message.

Gateway 7 looks up Bob, finds gateway 342, and forwards the message to that one gateway.
One extra lookup and one extra hop, instead of a broadcast.

*Cost:* a new piece of state on the hot path of every single message, and it is state that
is wrong the instant somebody's connection drops. Step 7 is about that wrongness.

:::

---

### Step 7: The registry is always a little bit wrong

A user disconnects by closing their laptop lid, losing signal in a tunnel, or having their
phone killed by the operating system. In none of those cases does the client get to tell
you. The socket simply stops, and the gateway finds out when a write fails or a heartbeat
is missed.

So the registry will sometimes say Bob is on gateway 342 when he is not.

Three things make that survivable, and none of them is trying to make the registry
correct.

**Heartbeats with a TTL.** The gateway refreshes each session key every 30 seconds and the
key expires after 90. A dead gateway's entire set of sessions evaporates on its own, with
no cleanup job and nobody to run it.

**A failed forward is not a failed message.** If gateway 342 says it has no such socket,
the message is not lost; it goes to the offline path in Step 8, exactly as if Bob had been
offline all along. The two paths converge, which is the thing that makes this safe.

**One session per device, not per user.** A user with a phone and a laptop has two
sockets, possibly on two gateways, and both want the message. The registry maps a user to
a **set** of connections.

:::decision

Treat the registry as a cache of where people probably are, never as the truth.

*Cost:* an occasional wasted forward. The alternative, a registry you trust, means a
message silently dropped every time somebody walks into a tunnel.

:::

<Checkpoint id="connections-and-routing" label="Persistent connections, and finding the person you are sending to" />

### Step 8: Store first, then deliver

The order of these two operations is the whole reliability story, and it is one line.

```python
def send(msg):
    msg.seq = conversations.next_seq(msg.conversation_id)
    messages.insert(msg)        # durable first

    ack_to_sender(msg)          # now it is safe to promise

    for device in registry.devices_of(msg.to):
        try:
            gateways.forward(device, msg)
        except Unreachable:
            pass                # Step 9: they will fetch it on reconnect
```

**Durable before acknowledged.** The sender's tick appears only after the message exists
somewhere that survives a crash. Acknowledging first and storing second means a crash in
between produces a message the sender believes was sent and the recipient never sees,
which is the one failure users genuinely cannot forgive.

**Delivery is best effort on top of storage.** The push is an optimisation over "the
client will fetch it", not a replacement for it. If the push fails, nothing is lost,
because the fetch path exists anyway for offline users and it is the same path.

:::decision

The offline path is the real delivery mechanism; the socket is a fast path over it.

Every client, on connect, asks for everything after the last sequence it has. That one
request covers the user who was offline for a week, the user whose push failed, and the
user whose gateway died mid-message, with no special case for any of them.

*Cost:* every message is written to durable storage before anybody hears about it, which
puts a database write in the latency path of a chat message. At 120,000 a second that
store has to be built for writes, which Step 13 is about.

:::

A duplicate is still possible: the client sends, the network drops the acknowledgement,
the client retries. So the client generates a **`client_id`** per message and the server
treats it as an [idempotency key](../cn-additional/5-api-idempotency). The same
`client_id` twice is one message and two acknowledgements.

<Checkpoint id="store-then-deliver" label="Storing before delivering, and why the offline path is the real one" />

### Step 9, Break #3: the time it was sent is not an ordering

:::broke

Order the conversation by timestamp and it will, eventually, be wrong.

**The client's clock is not trustworthy.** It can be minutes out, in either direction, and
on some devices the user can set it to anything they like. A message that claims to be
from yesterday will sort to yesterday.

**The server's clock is not one clock.** With 200 gateways and a cluster behind them, two
messages a hundred milliseconds apart can be stamped by two machines whose clocks differ
by more than that. NTP keeps them close, not identical, and "close" is not an ordering.

Two people replying quickly to each other is exactly the case where the gap between
messages is smaller than the skew between the machines stamping them. The conversation
renders out of order, which looks less like a distributed systems problem and more like
the product is broken.

:::

:::decision

A monotonic sequence number per conversation, assigned by one owner of that conversation.

Not a global ordering, which would need consensus across the cluster for every message and
is both expensive and unnecessary. **Per conversation** is the entire trick: order only
has to be correct within a conversation, because nobody can perceive the relative order of
two messages in two different chats.

So each conversation has a single owner, by hashing the conversation id to a shard, and
that owner hands out 1, 2, 3. One writer per conversation, so no coordination.

*Cost:* a conversation's throughput is bounded by one shard. For a two person chat this is
irrelevant, and Step 12 is where it starts to matter.

:::

---

### Step 10: What the sequence gives you free

Having numbered the messages, three features stop being features.

**Sync is one request.** "Give me everything after 117." No timestamps, no pagination
cursor, no ambiguity about what the client already has.

**Gaps are detectable.** A client holding 115, 116, 118 knows it is missing 117 and can
ask. Without sequence numbers a missing message is invisible, and an invisible missing
message is the worst class of bug in a chat system because nobody can report it.

**Receipts are a single number.** "Bob has read up to 117" is one integer per participant
per conversation, not a row per message per reader. In a group of 500 that is the
difference between 500 integers and 500 rows for every message sent.

This is the quiet lesson of the page: **the ordering decision paid for three unrelated
features**, which is the usual sign that it was the right abstraction rather than a patch.

---

### Step 11: Presence is more expensive than it looks

"Online" seems like a free side effect of holding the socket. It is not, because presence
is **read far more often than it changes** and it changes constantly.

A user opening a chat list with 200 contacts wants 200 presence values. Multiply by 20
million online users opening the app and presence can easily generate more traffic than
messages do.

Three things keep it cheap.

**Store it where the sessions already are.** A key per user with a TTL refreshed by the
heartbeat. Presence then has no separate write path at all: it is a side effect of the
thing that already runs every 30 seconds.

**Fan out presence changes only to people looking.** Subscribe to presence for the
conversations currently on screen, not for the whole contact list.

**Make it coarse.** "Online", "away", and "last seen about an hour ago" are what the
product shows. Rounding last-seen to the nearest few minutes collapses an enormous number
of updates into none, and nobody can tell.

---

### Step 12: Group chat, and the limit in Step 1

A group message is a fan-out, which is the [news feed](./2-news-feed) problem again, and
the answer here is different because the numbers are.

For a group of 500, fan out on write: look up all 500 members, push to whoever is online,
and the rest fetch on reconnect. 500 is small enough that this is a loop, not an
architecture.

The same design at 500,000 members is the celebrity problem with a different name, and it
breaks the same way: one message becomes half a million deliveries, the per-conversation
sequencer in Step 9 becomes a single bottleneck for a very busy room, and read receipts
become half a million integers per message.

Which is why Step 1 asked. A broadcast channel of 500,000 is a **different product**: it
is read heavy rather than write heavy, nobody expects receipts, and it wants fan-out on
read exactly like a feed. Saying that out loud, rather than trying to stretch one design
over both, is the answer an interviewer is listening for.

<Checkpoint id="ordering-and-groups" label="Why timestamps cannot order a chat, and what sequences buy" />

### Step 13: Storage, chosen by the access pattern

Two queries, and they are both the same shape.

**Everything in this conversation after sequence N**, which is every sync and every scroll
back.

That is a range scan over a key of `(conversation_id, seq)`, and it is the only access
pattern that matters. A store that is fast at appending and fast at ranged reads on a
sorted key is what this wants: Cassandra, HBase, DynamoDB, or a partitioned relational
table with that primary key. The choice is less important than noticing that **there is no
query here that is not a range scan on one conversation**.

What it must not be is a general purpose table queried by sender, by text, or by time
across conversations. Those are reporting and search questions, and they belong in a
different system fed asynchronously.

```sql
create table messages (
  conversation_id bigint      not null,
  seq             bigint      not null,   -- Step 9: the ordering
  id              bigint      not null,   -- globally unique, for references
  sender_id       bigint      not null,
  body            text        not null,
  created_at      timestamptz not null,   -- for display only, never ordering
  client_id       text        not null,   -- Step 8: the idempotency key
  primary key (conversation_id, seq)
);

create unique index messages_dedupe
  on messages (conversation_id, client_id);

-- One row per participant per conversation, not per message. The read
-- receipt for a whole conversation is one integer: see Step 10.
create table participants (
  conversation_id bigint not null,
  user_id         bigint not null,
  last_read_seq   bigint not null default 0,
  last_delivered_seq bigint not null default 0,
  primary key (conversation_id, user_id)
);

create index participants_by_user
  on participants (user_id, conversation_id);
```

The session registry and presence are not in there. They live in Redis, they are derived
from connections that currently exist, and losing all of it costs a reconnect rather than
any data.

---

### Step 14: The final design

```text
Alice sends to Bob

  Alice's socket
    -> gateway 7
    -> chat service
         assign seq
         write the message
         ack Alice
    -> registry: where is Bob?
         -> gateways 342, 88
    -> forward to both
         -> Bob's phone
         -> Bob's laptop
    a forward fails?
      nothing to do; Bob
      fetches on reconnect

Bob reconnects

  -> gateway 51
  -> register the session
     (TTL 90s, heartbeat 30s)
  -> "everything after seq 117"
  -> the range scan in Step 13
```

The shape to notice is that **the push path and the fetch path end in the same place**.
The socket is an optimisation that makes delivery feel instant; the thing that makes it
*reliable* is that every client asks for what it missed the moment it connects, and that
request does not care why it missed it.

---

### Step 15: What this does not cover

**End to end encryption.** It changes the product rather than the plumbing: the server
stores ciphertext, so no search, no moderation, no server-side previews, and key exchange
and multi-device become their own design.

**Voice and video.** A media problem, with its own transport, and the chat system is
reduced to the signalling channel that sets the call up.

**Search.** The store in Step 13 is deliberately bad at it. Search is a separate index fed
asynchronously, and it is where end to end encryption and search collide.

**Multiple regions.** The registry and the sequencer are both single-owner things, which
is comfortable in one region and the entire difficulty in several.

**The reconnect storm.** A gateway dies and 100,000 clients reconnect at once, each asking
for what it missed. It needs jittered reconnect backoff on the client and admission
control on the gateway, and it is the same shape as the cache stampede in the
[caching page](../sd-essential/2-caching-strategies).

---

### Step 16: The mental model

**Count connections, not requests.** A stateless tier is sized by throughput and any box
can serve any caller. A gateway tier is sized by how many sockets fit in memory, and a
given user is on exactly one box. Every hard part of this design comes from that sentence.

**Polling forces a choice between fast and affordable.** Two seconds is ten million
requests a second, 99% of them empty. Thirty seconds is not a conversation. The held
connection buys both and charges you state.

**Separate the tier that holds sockets from the tier that holds logic.** The expensive
thing to restart then becomes the thing that rarely changes.

**Store before you acknowledge.** A tick the user can see is a promise, and the only
unforgivable failure in a chat system is a message the sender believes was sent.

**The push is an optimisation over the fetch.** Make the offline path the real delivery
mechanism and the online path a fast version of it, and a failed push, a dead gateway and
a week-long absence all become the same, already-tested code path.

**Timestamps cannot order a conversation**, because the client's clock lies and the
servers' clocks disagree by more than the gap between two quick replies. A per-conversation
sequence is cheap because order only has to be right within a conversation, and it pays
for sync, gap detection and read receipts on its way past.

<Checkpoint id="mental-model" label="The final design and the mental model" />
