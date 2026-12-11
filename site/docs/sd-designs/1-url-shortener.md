---
id: 1-url-shortener
title: "Design a URL Shortener"
description: "A system design interview worked one decision at a time: why an auto-increment id is a public counter, why 301 is the status code that deletes your analytics, and why the cache stops being an optimisation and becomes the system."

sidebar_position: 1
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>

---

### How to read this page

The design at the bottom is not the answer. The answer is the order the decisions were
made in, and what each one cost.

> **If you are revising the night before**, read Steps 2, 4, 7 and 9, then the final
> design in Step 14. That is the spine: size it, notice the obvious key is a public
> counter, notice the obvious redirect throws away the thing you were going to measure,
> and notice the cache is no longer optional.

This is the first and shortest of the system design questions here, and it is deliberately
the foundation for the rest. It is the smallest problem where the read path and the write
path want completely different machinery, which is the idea every later question builds on.

Three things it leans on rather than repeating:
[back-of-the-envelope estimation](../sd-essential/1-back-of-the-envelope),
[caching strategies](../sd-essential/2-caching-strategies), and
[queues and asynchronous work](../sd-essential/4-queues-and-async).

---

### Picture it

A cloakroom at a theatre.

You hand over a coat, which is bulky and yours and hard to carry around. You get back a
numbered ticket, which is small and means nothing on its own. Later you present the ticket
and the coat comes back. The ticket is not a compressed coat; it is a **label that someone
is keeping a note against**, and the whole arrangement only works because the cloakroom
remembers the pairing.

A URL shortener is that, and the entire design follows from two facts about the cloakroom.

**Coats go in slowly and tickets are presented constantly.** One person hands over a coat.
That same person, and anyone they pass the ticket to, presents it over and over. Taking
coats is a quiet job; handing them back is the busy one, and you would not staff the two
desks the same way.

**The ticket numbers must not be 1, 2, 3.** If they are, anyone can guess a ticket they
were never given, and anyone standing outside counting can tell you exactly how many coats
you took today.

Everything below is those two sentences, worked out properly.

Here is the whole product, once, with real values, so the rest of the page has something
concrete to refer back to:

```text
Creating a link

  POST /shorten
    { "url": "example.com/long/x" }

  201 Created
    { "short": "sho.rt/aB3xK9p" }

Using it

  GET /aB3xK9p

  302 Found
    Location: example.com/long/x
```

That is it. Two endpoints. Everything difficult is in how often the second one is called
and what the key is allowed to be.

---

### Step 1: Pin down what we are building

Two operations, and it is worth saying them out loud before drawing anything.

**Shorten.** Give me a long URL, get back a short one.

**Redirect.** Give me a short one, send me to the long one.

Then the questions that change the design, which you should ask rather than assume:

**Can people choose their own alias?** Yes. It is a small feature that forces one real
decision later, and interviewers almost always want it.

**Do links expire?** Optionally, with a default of never.

**Do we count clicks?** Yes. This matters more than it sounds, and Step 7 is about why.

**Can a link be edited to point somewhere else?** No. Say so explicitly, because the answer
changes what you are allowed to cache and for how long.

Out of scope, stated rather than silently skipped: user accounts, paid tiers, spam and
malware checking, and the analytics dashboard itself. The pipeline that feeds it is in
scope because it touches the redirect path; the charts are not.

---

### Step 2: The numbers, before the boxes

Take **100 million new links a day**, which is the number these questions usually carry,
and a **100:1 read to write ratio**.

Each line below is one division you can do out loud. A day is rounded to 100,000 seconds
rather than 86,400, which is a 14% overestimate and makes every step a decimal shift.

**Writes.**

```text
100,000,000 links a day
  / 100,000 seconds
  = 1,000 writes a second
  x 3 at peak
  = 3,000 writes a second
```

**Reads.** At 100 reads per write:

```text
1,000 writes a second x 100
  = 100,000 reads a second
  x 3 at peak
  = 300,000 reads a second
```

**Storage.** A row is a short key, a long URL, an owner and two timestamps. The URL
dominates, 500 bytes is generous for one, so call the row 600 bytes.

```text
100M rows x 600 bytes
  = 60 GB a day
  x 400 days (a year)
  = 24 TB a year
  x 3 replicas, +50% indexes
  = about 100 TB on disk
```

Those three numbers have already decided most of the design, which is the whole reason for
doing them first.

:::decision

Three thousand writes a second and three hundred thousand reads a second is not one
system, it is two.

The write path is small enough to be boring: a few thousand inserts a second fits
comfortably on a partitioned relational store. The read path is two orders of magnitude
larger and is served from memory, with the database behind it as the thing that refills
the cache rather than the thing that answers the request.

*Cost:* every later decision has to be checked twice, once against each path. That is not
overhead, it is the job.

:::

Worth saying out loud: **24 TB a year rules nothing out and rules nothing in.** It is too
much for one machine over five years and nowhere near enough to be interesting. Scale here
is a throughput problem, not a volume one.

<Checkpoint id="scope-and-numbers" label="What we are building, and the two numbers that decide it" />

### Step 3: The obvious design, and how far it gets

A table, an auto-increment primary key, and the key encoded in base62.

```sql
create table links (
  id         bigserial primary key,
  long_url   text        not null,
  created_at timestamptz not null default now()
);
```

**Base62**, if you have not met it, is counting in an alphabet of 62 symbols instead of
10. The symbols are `0-9`, then `a-z`, then `A-Z`, which is 10 + 26 + 26, and they are
chosen because every one of them survives in a URL without being escaped.

It is the same operation as writing a number in decimal, with 62 where 10 would be:
divide, keep the remainder, repeat.

```text
125 in base62

  125 / 62 = 2 remainder 1
    2 / 62 = 0 remainder 2

  digits upwards: 2, 1 -> "21"
```

So id 1 becomes `1`, id 125 becomes `21`, and the useful part is how fast it grows: seven
base62 characters hold any id up to about 3.5 trillion, where seven decimal digits would
only reach ten million. **Short keys are the entire point of the product**, and this is
the cheapest way to get them.

It is genuinely appealing. The key is unique because the primary key is unique, so there is
no collision logic to write at all. It is the shortest possible key for a given number of
links, because the ids are dense. And it needs no extra storage, since the key is derived
from the id rather than stored beside it.

It is also wrong, for a reason that has nothing to do with any of that.

---

### Step 4, Break #1: a sequential key is a public counter

:::broke

`bit.ly/1`, `bit.ly/2`, `bit.ly/3`. Anybody can walk the whole space.

Two separate problems, and the second is worse than the first.

**Every link is enumerable.** Links people believed were unlisted, a draft document, an
invite, an unreleased page, are all one loop away from being found. Shortened links are
treated as semi-private by everyone who uses them, and a dense keyspace makes that belief
false.

**Your business is readable from outside.** Create two links an hour apart, decode both
ids, subtract. That is your volume, to anybody who wants it, continuously.

:::

The fix is that the key must not be derivable from anything, which means it is **random**
rather than **sequential**.

:::decision

A random key, stored, over an encoded auto-increment id.

*Cost:* the key is now a column rather than a derivation, so it costs storage and an index,
and uniqueness becomes something we have to arrange rather than something we inherit. Step
5 is the whole of that cost.

Two alternatives that sound like fixes and are not. **Hashing the long URL** (MD5, take the
first 7 characters) is deterministic, so the same URL always gives the same key, which
leaks that somebody else already shortened it and makes custom expiry impossible. **A
reversible scramble of the id**, such as Feistel or multiply-by-a-large-coprime, is not
guessable by eye but is still a bijection over a dense range, so the space is still fully
enumerable and the volume still leaks through timing.

:::

---

### Step 5: How long is the key, and how to insert it

Two questions, and the second one is where people lose marks.

**Length.** Pick the shortest length that does not run out, and show the division:

```text
6 chars: 62^6 = 56.8 billion
  / 100M a day = 568 days

7 chars: 62^7 = 3.52 trillion
  / 100M a day = 35,200 days
```

Thirty-five thousand days is ninety-six years. Six characters is eighteen months, which
is not a product, it is a deadline. Seven is the answer, and one extra character bought
sixty-two times the room.

**Collisions.** Random keys are drawn independently, so two links can draw the same
string. The question is when that starts happening often enough to matter, and the answer
is much earlier than people expect.

The reason is the **birthday problem**, which is worth a paragraph because the intuition
is genuinely wrong. In a room of 23 people there is a 50% chance two share a birthday,
even though there are 365 days. It feels wrong because you imagine *yourself* matching
someone, which is rare. But the question is whether *any pair* matches, and the number of
pairs grows far faster than the number of people: 23 people make 253 pairs.

The same thing happens with keys, and the rule of thumb is that collisions start around
the **square root** of the space:

```text
space       = 62^7
            = 3.52 trillion
sqrt(space) = 1.9 million keys
```

So at roughly **1.9 million links** you should expect your first collision. You will have
that many in the first few hours. By the time you hold a few billion keys, a meaningful
share of draws hit something already taken.

That is the important conclusion: **collisions are ordinary, not exceptional.** A design
that treats them as a rare error to be logged is a design that will be wrong on its first
day, so the write path has to absorb them as routine.

```python
def shorten(long_url, attempts=5):
    for _ in range(attempts):
        key = random_base62(7)
        try:
            db.execute(
                "INSERT INTO links (key, long_url) VALUES (%s, %s)",
                key, long_url,
            )
            return key
        except UniqueViolation:
            continue            # drew a key someone else holds; draw again
    raise Exhausted("could not find a free key")
```

:::decision

Insert and catch the unique violation, never check then insert.

`SELECT ... WHERE key = ?` followed by `INSERT` is a race with a window between the two
statements, and at three thousand writes a second that window is visited constantly. Two
requests both see the key free, both insert, and one of them overwrites a link that is
already in the wild and pointing somewhere else. The unique constraint is the only thing
in this system that can actually make the key unique, so it should be the thing that
decides.

*Cost:* a rare retry, and a loop with a bound on it so a pathological case fails loudly
instead of spinning.

:::

The alternative worth naming, because a good interviewer will ask, is a **key generation
service**: a separate component that pre-generates unused keys into a pool and hands them
out. It removes collisions from the write path entirely and gives you one more thing to
run, keep available and refill. At this scale the retry loop is simpler and the honest
answer is that you would reach for the pool when the retry rate became measurable.

<Checkpoint id="the-key" label="Why the key is random, how long it is, and how to insert it" />

### Step 6: The redirect

The read path is the whole product. Somebody clicks, and we have about 50 milliseconds
before it feels slow.

```text
GET /aB3xK9p
  -> look up aB3xK9p
  -> 30x, Location: the-long-url
```

Which leaves one question that looks like trivia and is not.

---

### Step 7, Break #2: 301 is the status code that deletes your analytics

:::broke

**301 Moved Permanently** is cached by the browser, and permanently means permanently.

The second time that person clicks the link, their browser does not ask you. Nor the
hundredth. The redirect happens inside the browser and you never see it.

Which takes three things with it. **Your click counts become wrong**, and wrong in a way
that looks plausible: you count first visits and nothing else. **You can never expire the
link**, because the browsers that cached it will keep redirecting after you have deleted
the row. And **you can never correct a mistake**, for exactly the same reason.

:::

The two side by side, since this is the whole decision:

| | **301 Moved Permanently** | **302 Found** |
| --- | --- | --- |
| Browser caches the redirect | Yes, indefinitely | No, it asks every time |
| Requests that reach us | First visit only | Every click |
| Click counts | First visits only, silently wrong | Correct |
| Can we expire a link? | No, cached browsers ignore it | Yes |
| Can we fix a wrong destination? | No | Yes |
| Load on our servers | Low | Everything |
| Latency for the visitor | Faster on repeat visits | One round trip, every time |

Read that table once and the choice is no longer about HTTP trivia. The left column is
cheaper and gives up three of the things in Step 1's requirements; the right column keeps
all three and hands you the traffic bill.

:::decision

**302 Found**, not 301.

*Cost:* every single click reaches our servers. The 300,000 reads a second in Step 2 are a
direct consequence of this choice rather than a fact about the world, and the entire cache
tier in Step 8 exists to pay for it.

That is the right trade here, because counting clicks is a stated requirement and
expiry is a stated feature, and 301 makes both impossible. If analytics were out of scope
and links were immutable and eternal, 301 would be the better answer and the load would
drop by whatever fraction of traffic is repeat visits.

Use **307** rather than 302 if you want to be precise about method preservation. For a
GET-only redirect they behave the same, and saying you know the difference is worth more
than the difference itself.

:::

This is the clearest small example of a theme worth naming out loud: **a caching decision
one layer up changed our traffic by an order of magnitude.** The browser is part of the
system whether or not it is drawn on the board.

---

### Step 8: The read path, which is a cache with a database behind it

300,000 reads a second does not come from a relational database, so the lookup is
cache-aside against Redis with the store behind it.

**Cache-aside**, in one sentence, is that the application looks in the cache first and, on
a miss, reads the database, puts the value in the cache and returns it. Nothing else
writes to the cache, which is why a cache outage here is a slow site rather than a wrong
one: every miss simply falls through.

```text
GET /aB3xK9p

  in-process  hit -> microseconds
  Redis       hit -> about 1 ms
  database    -> fill Redis, 302
```

The working set helps enormously. Link popularity is heavily skewed: a tiny fraction of
links take almost all of the traffic, and most links are clicked a handful of times in
their first days and then never again. A cache holding a few hundred million hot keys at
roughly 600 bytes each is tens of gigabytes, which is ordinary, and it should serve well
over 95% of reads.

Two details carry over from the [caching page](../sd-essential/2-caching-strategies) and
both matter here.

**Cache the misses.** Step 4 removed enumeration as a way to find real links, which means
anybody scanning now generates a stream of requests for keys that do not exist. Every one
of those is a cache miss and a database query. Caching the absence for a short TTL turns
that from a database problem into a memory problem.

**There is nothing to invalidate.** We decided in Step 1 that a link cannot be edited, and
that decision pays for itself here: a cached entry can never be stale, so it can have a
long TTL and no invalidation logic at all. Expiry is the one exception, and Step 11 handles
it by storing the expiry time inside the cached value so the reader can check it without
asking anyone.

<Checkpoint id="redirect-and-reads" label="The status code that decides the load, and the cache that absorbs it" />

### Step 9, Break #3: the cache is not an optimisation any more

:::broke

Redis restarts. Now 300,000 requests a second arrive at a database sized for 15,000.

The cache stopped being an optimisation somewhere around the second order of magnitude and
became the system. Nobody decided that; it happened while the hit rate was good and the
graphs were flat.

:::

The honest first move is to say that out loud, because an interviewer is listening for
whether you know the difference between a cache that makes things faster and a cache the
service cannot survive without.

Then four things, none of which is "add more Redis".

**Replicas and failover,** so losing one node is not losing the cache.

**A small in-process cache** on each application server, a few thousand of the hottest
keys with a short TTL. It is tiny and it covers the first seconds of a cold shared cache,
which is exactly the window that kills you.

**Bounded concurrency to the database.** Not the whole stampede defence from the caching
page, just the part that matters at this scale: a cap on simultaneous database queries per
server so a cold cache produces a queue instead of a collapse. Requests that cannot be
served fail fast with a 503, which a client can retry, rather than everybody waiting
together for a database that has stopped answering.

**Warm the cache before taking traffic.** A new node that joins the pool empty is a small
version of the same event, repeated on every deploy.

:::decision

Treat a cold cache as a real operating condition rather than an incident.

*Cost:* the in-process tier can serve a value a few seconds out of date. Since links are
immutable, the only thing that can be stale is an expiry, and being a few seconds late to
expire a link is a trade worth making in exchange for surviving a failover.

:::

---

### Step 10: Custom aliases

`short.link/my-campaign` instead of `short.link/aB3xK9p`.

The data model does not change, because a custom alias is a key somebody chose rather than
one we drew. It goes in the same column with the same unique constraint, and the same
insert-and-catch handles two people racing for the same word.

What does change is what a failure means. A random key colliding is invisible and we retry.
A custom alias colliding is a person being told no, so it needs a real error rather than a
retry, and the retry loop from Step 5 must not be allowed to quietly hand them a different
word than the one they asked for.

Three details worth mentioning unprompted. **Reserve your own routes**, so nobody takes
`/login`, `/api` or `/about`. **Decide on case**, because `/Sale` and `/sale` being
different links will generate support tickets forever, and the usual answer is to store
the key as given and match case-insensitively with a unique index on the lowercase form.
**Set a minimum length** above your generated length, or keep custom aliases in a separate
namespace, so a custom alias can never collide with a future random one.

---

### Step 11: Expiry, and why it is not a cron job

Add a nullable `expires_at`. A row with null never expires.

The instinct is a job that deletes expired rows every night. That is fine for the storage
and useless for the read path, because between midnight and the click, the cache still
holds the value.

So **the check belongs at read time**, and the expiry travels with the cached value:

```python
entry = cache.get(key)
if entry and entry["expires_at"] and entry["expires_at"] < now():
    return 410          # Gone, and more useful to a client than 404
```

The cleanup job still runs, but its job is reclaiming storage rather than enforcing
correctness, which means it can be slow, late, or skipped for a week without anybody
noticing.

---

### Step 12: Counting clicks without slowing the redirect

The redirect has a 50 millisecond budget. Writing an analytics row inside it spends part of
that budget and, worse, makes the redirect fail when the analytics store is unhealthy.

So it leaves the request path. The handler emits an event and returns; a consumer
aggregates. This is the [queues page](../sd-essential/4-queues-and-async) applied directly,
including the part people forget: delivery is at-least-once, so the consumer must be
idempotent or the counts drift upwards forever.

For counts specifically there is a cheaper option worth naming. A click is a single
increment, nobody needs it to be exact, and losing a few seconds of them on a crash is
survivable.

That is precisely the case where **write-behind** is appropriate: instead of writing each
click to the database, you increment a counter in Redis and flush the total to the
database every few seconds. A thousand clicks become one row update rather than a
thousand. The catch, and the reason it is wrong for money, is that an acknowledged
increment living only in memory is gone if that node dies. For a click count that is an
acceptable loss; for a balance it never is.

Keep the queue for anything you want per-event, such as referrer and country, and keep
the counter in memory.

:::decision

Analytics are asynchronous, and the counter is approximate.

*Cost:* a dashboard that lags by seconds and a count that can be a little low after a
crash. In exchange, the analytics pipeline can be completely down and every link still
works, which is the right way round: the redirect is the product and the count is a
report.

:::

<Checkpoint id="features-and-analytics" label="Aliases, expiry, and keeping analytics off the redirect path" />

### Step 13: Indexing, derived from the queries

There are only three queries, which is what makes this a good first design.

**Look up by key**, 300,000 a second. The key is the lookup, so make it the primary key
rather than adding a surrogate id with a unique index beside it. One index, and the row is
in the leaf.

**Insert**, 3,000 a second. A random primary key means inserts land all over the index
rather than at the end, which costs more page splits and more write amplification than a
sequential key would. That is the price of Step 4 and it is worth paying. It is also the
reason this is worth saying before an interviewer says it to you.

**List my links**, which is rare and human-paced. An index on `(owner_id, created_at desc)`
covers it.

What there is no index for: `long_url`. Nothing in the product looks a link up by its
destination, and an index on a 500 byte column to support a query nobody makes is pure
cost.

---

### Step 14: The final design

```sql
create table links (
  -- The key IS the primary key. The lookup is by key three hundred thousand
  -- times a second, and a surrogate id would mean a second index to get here.
  key          varchar(7)  primary key,
  long_url     text        not null,
  owner_id     bigint,
  created_at   timestamptz not null default now(),
  -- Null means never. Checked at read time, not by a job: see Step 11.
  expires_at   timestamptz,

  -- Custom aliases, stored as the owner typed them and matched without case,
  -- so /Sale and /sale cannot be two different links.
  constraint links_key_shape check (key ~ '^[A-Za-z0-9]{1,7}$')
);

create unique index links_key_lower on links (lower(key));
create index links_by_owner on links (owner_id, created_at desc)
  where owner_id is not null;

-- Clicks are aggregated, not one row per click. One row per link per day is
-- four orders of magnitude smaller and answers every question the dashboard
-- actually asks.
create table link_clicks_daily (
  key    varchar(7) not null references links (key) on delete cascade,
  day    date       not null,
  clicks bigint     not null default 0,
  primary key (key, day)
);
```

And the shape of the system around it:

```text
   WRITE  (3k/s peak)                READ  (300k/s peak)

   POST /shorten                     GET /aB3xK9p
        |                                 |
   draw a random key                 in-process cache  (hottest few thousand)
        |                                 |  miss
   INSERT, catch unique               Redis  (cache-aside, negative caching,
        |                                 |   expiry inside the value)
   return short url                       |  miss
                                      database  (bounded concurrency)
                                          |
                                      302 + Location
                                          |
                                      emit click  ->  queue / counter  ->  daily rollup
```

The asymmetry is the point. The write path is a single insert against a relational store.
The read path is three tiers of memory with that same store at the bottom, and almost all
of the engineering is on that side.

---

### Step 15: What this does not cover

Said plainly, because an interviewer would rather hear the boundary than discover it.

**Multiple regions.** Everything above is one region. Going global means the cache and the
redirect move to the edge, the write path stays central, and you inherit a replication lag
window where a brand new link 404s for somebody on another continent. The usual fix is to
serve the creating region's copy for the first few seconds.

**Abuse.** Shorteners are a phishing tool, and in reality a large part of the work is
scanning destinations, blocklists and takedowns. It is out of scope here and it is not out
of scope in the job.

**Deleting a key safely.** Keys should probably never be reused after deletion, because
the link still exists in somebody's email from two years ago and pointing it at a new
destination is worse than a 404.

**The analytics product itself.** Aggregation beyond a daily rollup, unique visitors,
referrer breakdowns and retention are a data engineering question rather than this one.

---

### Step 16: The mental model

**Size it first, because the two paths are different systems.** Three thousand writes and
three hundred thousand reads is not one design with a cache bolted on; it is a boring write
path and a read path that is mostly memory.

**The key is random because a dense keyspace is a public counter.** Not for uniqueness,
which the database gives you either way, but because sequential ids make every link
enumerable and your volume readable from outside.

**Let the unique constraint decide.** Check-then-insert is a race at any real write rate,
and the constraint is the only part of the system that can actually promise uniqueness.

**The status code is an architecture decision.** 301 hands your traffic to the browser and
takes your analytics and your expiry with it. 302 keeps all three and multiplies your read
load, and the cache tier is the bill for that choice.

**Know when a cache stopped being optional.** It happens quietly, while the hit rate is
good, and the first time anybody finds out is a failover. Decide it on purpose, and design
for the cold start.

**Keep the product's path and the reporting path apart.** The redirect must work when the
analytics pipeline is down, which means the count is asynchronous and approximate, and
that is the correct way round.

<Checkpoint id="mental-model" label="The final design and the mental model" />
