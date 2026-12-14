---
id: 7-leaderboard
title: "Design a Real-Time Leaderboard"
description: "A system design interview worked one decision at a time: why a database sort cannot answer a rank query, why the structure that can is a single hot key, and why sharding it destroys the only thing it was for."

sidebar_position: 7
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>

---

### How to read this page

The design at the bottom is not the answer. The answer is the order the decisions were
made in, and what each one cost.

> **If you are revising the night before**, read Steps 2, 4, 6 and 8, then the final
> design in Step 11. That is the spine: notice that "my rank" is a different query from
> "top ten", notice that the only structure that answers it cheaply is one key on one
> machine, notice that sharding that key destroys global rank, and notice that the way
> out is to stop answering the question exactly.

This is the question where **the small query is the hard one**. Showing the top 100 is
easy at any scale. Telling player 4,318,002 that they are ranked 2,847,119th is the part
that breaks every obvious design.

Two things it leans on rather than repeating:
[consistent hashing](../sd-essential/5-consistent-hashing) and
[caching strategies](../sd-essential/2-caching-strategies).

---

### Picture it

A marathon with five million runners and one finish line.

Showing the leaders is trivial. Someone stands at the line with a clipboard and writes
down the first hundred people through. The list is a hundred names long, it changes
slowly, and anybody who wants it can have a photocopy.

Now a runner somewhere in the middle shouts "what position am I?"

To answer exactly, you have to count everyone ahead of her. Not look them up: count them.
Two and a half million people, right now, while they are still moving and while the count
is changing. By the time you have finished counting, the answer is wrong.

And here is the thing worth noticing before any technology appears: **she does not want
the number.** She wants to know whether she is doing well. "You are in the top 40%" is a
better answer than a seven digit number she cannot interpret, and it is a thousand times
cheaper to produce.

**The expensive query is the one nobody actually needed.** The rest of this page is about
what to build before you work that out, and how to climb out once you have.

---

### Step 1: Pin down what we are building

"Leaderboard" hides at least four queries with wildly different costs.

1. **Top N.** The first 100 scores, descending. Read constantly, changes slowly.
2. **My rank.** The exact position of one player among all players.
3. **Around me.** The ten players above and below a given player.
4. **My score.** Trivial, a key lookup.

Queries 1 and 4 are easy. Query 3 is easy once you can do query 2, because the hard part
of "around me" is knowing where "me" is. **Query 2 is the whole problem.**

Then the dimensions, which multiply everything:

- **Time windows**: all-time, this month, this week, today. Each is a separate
  leaderboard, not a filter on one.
- **Scopes**: global, per country, per friend group, per guild. Also separate
  leaderboards.
- **Game modes**: usually separate again.

Worth saying out loud: these multiply. Four windows times three scopes is twelve
leaderboards, and the friend-group scope is not twelve, it is one per player, which is a
different problem that we will come back to.

Scope for this page: **one global leaderboard with time windows**, with the per-country
case handled and the friends case named as out of scope.

---

### Step 2: The numbers, before the boxes

- 50 million registered players, 5 million daily active.
- Each active player finishes about 10 matches a day, so **50 million score updates a
  day**, around 580 a second, peaking at perhaps **2,000 a second**.
- Reads dominate, as always. Say every active player opens the leaderboard 10 times a
  day: 50 million reads a day, and leaderboard views cluster hard around events, so
  peak **5,000 a second**.
- A score entry is a player ID and a number. Call it 8 bytes of score and 20 bytes of ID.
  Raw, 50 million entries is **1.4 GB**.

That last number is the one that shapes everything, so it is worth being careful with it.
Raw data is 1.4 GB. In a Redis sorted set, which is a skip list plus a hash table, the
per-entry overhead is real: budget 60 to 100 bytes an entry, so **3 to 5 GB**.

:::decision
**The entire global leaderboard fits in memory on one machine.**

At 5 GB this is not close. A machine with 64 GB of RAM holds it ten times over, with room
for every time window and every country.

*Cost:* "fits on one machine" is a statement about memory, not about throughput or
availability. It tempts you into a single-node design, and the single node is the thing
that will break in Step 6. Fitting in memory is necessary for the good design here, and
nowhere near sufficient.
:::

---

### Step 3: The obvious design, and how far it gets

Scores are in the database already. The leaderboard is a query.

```sql
SELECT player_id, score
FROM scores
ORDER BY score DESC
LIMIT 100;
```

With an index on `score`, this is genuinely fast. The index is sorted, so the database
walks the first 100 entries and stops. Microseconds. There is nothing wrong with it.

Top N is solved. Now the other query:

```sql
SELECT COUNT(*) FROM scores WHERE score > 8400;
```

This one has to count. The index helps, in that the database can scan index entries
rather than rows, but **it still has to visit every entry above the cutoff**. For a
player in the middle, that is 25 million index entries. Hundreds of milliseconds at best,
and you are doing it 5,000 times a second against the primary database.

The standard first attempt is `ORDER BY score DESC LIMIT 10 OFFSET 2847119`, and it is
worse, because `OFFSET` is not a seek. The database produces and discards 2,847,119 rows
to reach the ones you asked for. The deeper the page, the slower it gets, which is
exactly backwards: the players with the worst ranks suffer the slowest queries.

<Checkpoint id="scope-and-numbers" label="Why top N is easy, why exact rank is a count, and why OFFSET makes it worse" />

---

### Step 4, Break #1: a sorted index cannot count without walking

:::broke
It is 8pm, a tournament ends, and 400,000 players open the app at once to see where they
placed.

Each one issues a rank query. Each rank query scans a few million index entries. The
database is now doing roughly a trillion index entry visits a minute, the buffer pool is
thrashing, and queries that have nothing to do with leaderboards, like logging a player
in, are queued behind it.

The leaderboard did not get slow. **The leaderboard took the database down**, and with it
the game.
:::

The insight the interviewer is waiting for: a B-tree index gives you **ordering**, which
makes "find the first 100" fast. It does not give you **rank**, because a B-tree node
does not know how many entries sit below it.

The structure that does know is a skip list with span counts, or any order-statistic
tree: each node records how many elements are underneath it, so a rank is a walk down the
tree summing spans, in O(log n). About 26 steps for 50 million entries, rather than 25
million.

That is what a Redis sorted set is.

:::decision
**A Redis sorted set is the index, and the database stays the source of truth.**

Four operations, all O(log n), all microseconds:

```
ZADD   leaderboard:global 8400 player:4318002   -- record a score
ZREVRANK leaderboard:global player:4318002      -- exact rank
ZREVRANGE leaderboard:global 0 99 WITHSCORES    -- top 100
ZREVRANGE leaderboard:global 2847114 2847124    -- around me
```

A rank query drops from hundreds of milliseconds to roughly 20 microseconds. The database
no longer serves leaderboard reads at all.

*Cost:* two stores that can disagree. The write path now has to update both, and a
failure between them leaves the leaderboard wrong. And Redis durability is weaker than
you want for a system of record, which is why it is the index and not the truth.
:::

On that second cost, the honest answer is that the sorted set is **derived state, and
derived state must be rebuildable**. Write the score to the database first, then update
Redis. If Redis is lost, replay from the database. At 50 million entries a rebuild via
pipelined `ZADD` is a few minutes, which is an acceptable recovery time for a leaderboard
and would not be for a bank balance.

Keep AOF persistence on with `everysec` anyway, because a few minutes of rebuild is fine
as a disaster path and bad as a routine restart.

---

### Step 5: Time windows and ties

**Time windows** are separate keys, not filters:

```
leaderboard:global:alltime
leaderboard:global:2026-12
leaderboard:global:2026-W50
leaderboard:global:2026-12-14
```

A score update writes to all four. Four `ZADD`s in one pipelined round trip is still one
round trip, so the cost is bandwidth rather than latency.

The daily and weekly keys get a TTL and expire themselves, which is the main reason to
prefer this over a timestamp filter: **the cleanup is free and automatic**, and a
leaderboard with a timestamp column would need a scheduled deletion job that will one day
not run.

A subtlety worth raising: if the score is cumulative, `ZADD` is wrong for the windowed
keys, because `ZADD` sets rather than adds. Use `ZINCRBY` for windows that accumulate and
`ZADD GT` for an all-time best that should only ever go up. Knowing that `ZADD` has a
`GT` flag is a small thing that signals you have used this rather than read about it.

**Ties.** With 50 million players and integer scores, ties are not an edge case, they are
most of the data. Two players on 8,400 both have the same `ZREVRANK`, and which one
appears first is arbitrary, which means a player's displayed rank can flicker between two
values on refresh without their score changing. Players notice this and report it as a
bug.

The fix is to break ties inside the score. A Redis sorted set score is a double with 53
bits of integer precision. Put the real score in the high bits and an inverted timestamp
in the low bits, so that for equal scores, whoever got there first ranks higher:

```
composite = score * 2^20 + (2^20 - 1 - minutes_since_epoch_bucketed)
```

The arithmetic has to fit in 53 bits, which bounds how much precision you can give each
part, and that bound is worth stating rather than hand-waving.

<Checkpoint id="the-sorted-set" label="Why a skip list with span counts answers rank in log time, separate keys per window, and ties broken inside the score" />

---

### Step 6, Break #2: one key, one core

:::broke
The sorted set is one key. One key lives on one Redis node, and Redis executes commands
on a single thread.

Every one of the 2,000 score updates a second and every one of the 5,000 reads a second
hits the same key on the same thread on the same machine. At roughly 100,000 simple
operations a second per Redis core you have headroom, until a tournament ends and reads
go to 50,000 a second.

Now add a replica to spread the reads. The replica serves `ZREVRANK` fine, but it is
asynchronous, so a player who just finished a match queries their rank and sees their old
score, because their write has not replicated yet. They refresh, hit the primary, see the
new one, refresh again, hit a replica, see the old one.

And the real problem underneath: **you cannot shard your way out.** Split the players
across four sorted sets and `ZREVRANK` returns the rank within a shard. Shard rank is
meaningless. Global rank is the one thing the structure was for, and sharding is exactly
the operation that destroys it.
:::

This is the crux of the question. The structure that makes rank cheap is also the
structure that cannot be partitioned, because rank is a global property.

:::decision
**Separate the two queries and solve each with the cheapest thing that works.**

**Top N** is tiny, slow moving, and identical for everybody. Compute it once a second and
cache it. One `ZREVRANGE 0 99` a second on the primary, result in a local cache on every
API server with a one second TTL. 50,000 reads a second become 1, and they are served
from process memory in nanoseconds. A leaderboard that is one second stale is not a
defect; nobody can tell.

**Exact rank** stays on the primary, and we reduce how often it is asked rather than
making it faster. It is already 20 microseconds; the problem was never its cost, it was
the number of calls.

*Cost:* the top 100 and your own rank can now briefly disagree, because one is up to a
second old and the other is live. A player who just took 3rd place may see themselves
ranked 3rd while the displayed top 100 still shows the old order. It is visible, it is
rare, and it is the correct thing to trade.
:::

For read-your-own-writes, route **a player's own rank query to the primary** and let
everything else go to replicas. That is a small amount of routing logic and it removes
the flicker entirely, because the only query where staleness is noticeable is the one
about yourself.

<Checkpoint id="rank-is-global" label="Why a sorted set cannot be sharded, and why top N and my rank are solved separately" />

---

### Step 7: Growing past one machine

Suppose the game succeeds and there are 500 million players, or the entry size grows, and
one node is genuinely not enough.

You cannot shard and keep exact rank. So stop providing exact rank.

:::decision
**Approximate rank through a score histogram, and exact rank only near the top.**

Keep a bucketed count: how many players are in each score band. With bands 100 points
wide and scores up to 100,000, that is 1,000 counters, which is nothing. They are
incremented on write and they can live anywhere, because a counter is trivially
shardable.

To rank a player on 8,437:

1. Sum the counters for every band above 8,500. That is a handful of additions over data
   small enough to be in every process's memory.
2. Within the player's own band, count exactly. The band has maybe 50,000 players, which
   is a small sorted set that can live on any shard.

Rank is now **sum of counters above, plus exact position within one band**, and both
halves are shardable. The answer is exact, as long as the counters are exact.

*Cost:* the counters are a second derived structure that can drift from the sorted sets,
so they need their own rebuild path. And the within-band sorted sets rebalance as the
score distribution shifts over a game's lifetime, which is operational work that the
single key did not need.
:::

For the top of the board, where exactness genuinely matters because prizes depend on it,
keep one unsharded sorted set holding only the top 10,000 players. It is 10,000 entries,
it fits anywhere, and it is the only place exact global rank is actually required.

**The top 10,000 need a perfect answer. Everyone else needs a believable one.** Building
one system that serves both is the mistake; building two is the design.

---

### Step 8, Break #3: the friends leaderboard

:::broke
The product team asks for "rank among your friends". It sounds smaller than the global
board, so it sounds easier.

It is not. A global leaderboard is one sorted set shared by 50 million players. A friends
leaderboard is **one sorted set per player**, because every player's friend list is
different, and 50 million small sorted sets is far more memory than one large one.

Worse, a single score update now invalidates every friend board that player appears in.
A player with 500 friends means 500 boards to update per score.
:::

:::decision
**Do not materialise friend boards. Compute them on read with `ZSCORE`.**

A friend list is a few hundred entries. On read, fetch the player's friend IDs, issue one
pipelined `ZSCORE` per friend against the global sorted set, and sort the few hundred
results in the application.

A few hundred `ZSCORE` calls in one pipeline is one round trip and well under a
millisecond. Sorting 300 numbers in the application is nothing.

*Cost:* this is linear in friend count, so it fails for a player with 50,000 friends,
which is why follower-style products cap it or treat large accounts differently. And it
cannot answer "rank among friends" for an arbitrary cutoff without fetching all of them,
which is fine at 300 and not at 50,000.
:::

The general shape is worth naming because it comes up constantly: **fan-out on write is
right when the result is read far more often than it changes; fan-out on read is right
when the audience for each result is small and specific.** A global board is read by
everyone, so precompute it. A friends board is read by one person, so compute it then.

<Checkpoint id="approximation" label="Histogram buckets for approximate rank, an exact top 10,000, and friends computed on read" />

---

### Step 9: The write path, end to end

Pulling the pieces into one sequence. A match ends and player 4,318,002 scores 8,400.

1. **Game server writes the match result to the database.** This is the durable record and
   it is the only step that must not be lost.
2. **The write is published to a stream** (Kafka, or similar), partitioned by player ID.
3. **A consumer updates Redis**: pipelined `ZADD` to the all-time key and `ZINCRBY` to
   the daily, weekly and monthly keys, plus the band counter increment.
4. **The top 100 cache refreshes on its own schedule**, once a second, independent of any
   particular write.

Routing the stream **through a consumer rather than updating Redis from the game server**
is worth defending, because an interviewer will ask why the extra hop:

- Score updates for one player are processed in order, because they are in one partition.
  Two matches finishing within milliseconds cannot apply backwards.
- If Redis is down, the stream buffers. Scores are not lost, they are late, and the
  consumer catches up.
- A rebuild is replaying the stream from an offset, which is a mechanism you already have
  rather than a script somebody writes under pressure at 3am.

The cost is latency: a score takes perhaps 50ms longer to appear on the board. For a
leaderboard that is invisible. For something where the player watches the number change
in real time, you would write Redis directly and accept the weaker ordering, and saying
which you would pick and why is the answer the question wants.

**Anti-cheat** deserves one sentence, because leaderboards attract cheaters the way
nothing else in a game does: scores should be validated server side before they are
written, and a leaderboard built from client-reported scores is a leaderboard of whoever
is best at modifying the client.

---

### Step 10: The final design

```
  game server
       |
       v
  +----------+   match result, durable
  | database |   source of truth
  +----------+
       |
       v
  [ score stream, partitioned by player id ]
       |
       v
  +---------------+
  | score consumer|  ordered per player, buffers if Redis is down
  +---------------+
       |
       +-------------------+-------------------+
       v                   v                   v
  +----------------+  +-----------+   +------------------+
  | sorted sets    |  | band      |   | top 10,000       |
  |  :alltime      |  | counters  |   | exact, unsharded |
  |  :2026-12      |  | (1,000)   |   +------------------+
  |  :2026-W50     |  +-----------+
  |  :2026-12-14   |      shardable
  +----------------+
       |
       |  primary: own rank (read your own writes)
       |  replicas: everything else
       v
  +-------------+     ZREVRANGE 0 99, once a second
  | API servers |     cached in process, 1s TTL
  +-------------+     friends: pipelined ZSCORE on read
       |
       v
    clients
```

In one sentence: **the database owns the truth, a stream carries it in order, sorted sets
answer rank in log time on one node, the top 100 is a one second cache that absorbs
almost all the read traffic, and when one node is no longer enough you stop answering
rank exactly.**

---

### Step 11: What this does not cover

- **Multi-region.** A global leaderboard with players in three continents needs one
  authoritative region for the sorted set, with the others reading a replica and
  accepting a hundred milliseconds of staleness. The alternative, a leaderboard per
  region, is a different product rather than a different implementation.
- **Season rollover.** Archiving a season's final standings and starting a new board is a
  scheduled job with an awkward moment in the middle where both are live. It is real work
  and it is not architecture.
- **Prize integrity.** If money depends on the final ranking, the board you display and
  the board you pay out from should not be the same artifact. Pay out from a frozen
  snapshot computed from the database, not from Redis.
- **Percentile display.** Mentioned in Step 0 and worth building: "top 12%" comes free
  from the band counters and is a better answer for most players than a seven digit rank.

---

### Step 12: The mental model

**One. Ordering is not rank.** An index gives you the first N cheaply and tells you
nothing about how many things are below a given entry. Rank needs a structure that counts
as it goes, and that is the one thing a B-tree will not do for you.

**Two. Rank is global, so it cannot be sharded.** This is the hard constraint of the whole
question. The moment you split the data, the number you were computing stops existing.
Every scaling answer here is a way of not needing it.

**Three. The two queries are not one system.** Top N is small, shared and cacheable. My
rank is large, personal and live. Trying to serve both from one path makes both worse.

**Four. Ask who needs the exact number.** The top 10,000 do, because prizes depend on it.
The other 49,990,000 want to know roughly how they are doing, and a band counter answers
that with arithmetic that fits in a process's memory. The expensive query is usually the
one nobody asked for.

<Checkpoint id="mental-model" label="The final design and the mental model" />
