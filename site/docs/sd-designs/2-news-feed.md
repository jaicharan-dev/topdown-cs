---
id: 2-news-feed
title: "Design a News Feed"
description: "A system design interview worked one decision at a time: why the obvious query reads five hundred places to return twenty rows, why one celebrity breaks the fix, and why most of the work you do is delivered to people who will never look."

sidebar_position: 2
sidebar_class_name: sidebar-hard
---

<span className="badge badge--danger margin-bottom--md">Hard</span>

---

### How to read this page

The design at the bottom is not the answer. The answer is the order the decisions were
made in, and what each one cost.

> **If you are revising the night before**, read Steps 2, 4, 6 and 9, then the final
> design in Step 14. That is the spine: count the deliveries, notice the obvious query
> does its work on the wrong side, notice one celebrity destroys the fix, and notice most
> of the work is delivered to nobody.

This is the second system design question here and the first hard one. Where the
[URL shortener](./1-url-shortener) had a read path and a write path that were simply
different sizes, this one has a read path and a write path that are **the same work**,
and the entire question is which side of the system you choose to do it on.

It leans on [estimation](../sd-essential/1-back-of-the-envelope),
[caching](../sd-essential/2-caching-strategies) and
[queues](../sd-essential/4-queues-and-async) rather than repeating them.

---

### Picture it

A noticeboard in a village hall, and a postal service.

Everyone in the village writes notes, and everyone subscribes to some of their
neighbours. When you walk in, you want to see the recent notes from exactly the people
you follow, newest first. There are two honest ways to run this.

**One noticeboard, sorted on demand.** Everybody pins their notes to a single big board.
When you arrive, you read the whole board, pick out the notes from your own neighbours,
sort them and read the top twenty. Nothing happens when a note is written. Everything
happens when somebody walks in.

**A pigeonhole each.** Everybody has their own little box. When you write a note, the
hall staff copy it into the box of every single person who follows you. When you walk in,
you take the top twenty out of your box and leave. All the work happened when the note
was written, and reading is almost free.

Those two are **fan-out on read** and **fan-out on write**, and they are the whole
question. The first does enormous work on every visit. The second does enormous work on
every note. Which is cheaper depends entirely on a ratio you have to go and measure.

And there is a third thing the village discovers the first time somebody famous moves in,
which is Step 6.

Here is the product, once, so the rest of the page has something to point at:

```text
Posting

  POST /posts
    { "text": "finally fixed it" }
  201 Created
    { "id": 9087, "at": "..." }

Reading

  GET /feed?cursor=...
  200 OK
    [ 20 posts, newest first ]
```

---

### Step 1: Pin down what we are building

**Post.** Write something. Text, maybe an image.

**Feed.** Give me recent posts from the people I follow, newest first.

**Follow and unfollow.** The edges that decide whose posts reach whom.

Then the questions that change the design:

**Is the feed chronological or ranked?** Start chronological and say you are starting
there. Ranking is a machine learning problem bolted onto the top of this one, and
pretending otherwise in the first ten minutes is how people lose the thread.

**How stale may it be?** Seconds. A feed is not a bank balance, and saying this out loud
early buys you nearly every optimisation later in the page.

**Is the follow graph symmetric?** No. Following is one directional, like Twitter rather
than Facebook, which is what makes the celebrity problem in Step 6 possible at all.

Out of scope, said rather than skipped: ranking, ads, notifications, direct messages, and
the media pipeline for images and video. Privacy and blocking are in scope, barely,
because Step 11 shows they cannot be left to the end.

---

### Step 2: The numbers, and the one that is not obvious

Take **200 million daily users**, each posting **twice** and opening the feed **ten
times**.

**Posts.**

```text
200M users x 2 posts
  = 400,000,000 posts a day
  / 100,000 seconds
  = 4,000 posts a second
  x 3 at peak
  = 12,000 posts a second
```

**Feed reads.**

```text
200M users x 10 opens
  = 2,000,000,000 reads a day
  / 100,000 seconds
  = 20,000 reads a second
  x 3 at peak
  = 60,000 reads a second
```

A 5:1 read to write ratio, which for a consumer product is surprisingly low, and if you
stop here you will design the wrong system. **The number that matters is not reads per
write. It is how many people each post has to reach.**

Call the average following **200 people**.

```text
400M posts x 200 followers
  = 80,000,000,000 deliveries
    a day
  / 100,000 seconds
  = 800,000 deliveries
    a second
```

:::decision

Fan-out, not the read to write ratio, is the size of this problem.

Eighty billion deliveries a day is the real workload. It is two hundred times the number
of posts and forty times the number of feed reads, and it exists whether you pay for it
at write time or at read time. Every decision from here is about **where** that
multiplication happens and how much of it you can avoid doing at all.

*Cost:* a design that optimises the 5:1 ratio and ignores the 200x is optimising the
wrong number by two orders of magnitude.

:::

<Checkpoint id="scope-and-fanout" label="What we are building, and why fan-out is the real number" />

### Step 3: The obvious design, and how far it gets

Two tables and one query.

```sql
create table posts (
  id         bigint primary key,
  author_id  bigint      not null,
  body       text        not null,
  created_at timestamptz not null default now()
);

create table follows (
  follower_id bigint not null,
  followee_id bigint not null,
  primary key (follower_id, followee_id)
);
```

```sql
select p.*
from posts p
join follows f on f.followee_id = p.author_id
where f.follower_id = :me
order by p.created_at desc
limit 20;
```

This is **fan-out on read**: nothing happens when you post, and the feed is assembled from
scratch every time somebody asks.

It is genuinely the right answer for a long time. It is one query, there is nothing to
keep in sync, a deleted post disappears everywhere immediately because there is only one
copy of it, and following somebody shows you their history instantly. For a product with
thousands of users it would be a mistake to build anything else.

It stops working for a reason that is visible in the query itself.

---

### Step 4, Break #1: twenty rows, assembled from five hundred places

:::broke

To return twenty posts, that query has to look at the recent posts of **everyone you
follow**, merge them, sort the merged set, and throw almost all of it away.

Follow 500 people and the database touches 500 authors' timelines to produce 20 rows.
Then it does it again for the next person, who follows a different 500.

```text
60,000 feed reads a second
  x 500 authors each
  = 30,000,000 timeline
    lookups a second
```

And `posts` is sharded by author, because that is the only sensible key for it, so those
500 lookups are spread across every shard you own. One feed load is a **scatter-gather
across the whole cluster**, and the slowest shard of the 500 sets the latency for the
whole request.

:::

The work is quadratic in the wrong place: it is paid on every read, and reads are the
thing users wait for.

:::decision

Precompute each user's feed when a post is written, not when the feed is read.

The insight is that the merge result barely changes between two reads. A user opens the
feed ten times a day and the same twenty posts are reassembled each time from the same
five hundred timelines. Doing it once at write time and storing the answer turns 30
million lookups a second into one lookup per read.

*Cost:* the whole of Step 5. You have just signed up for 800,000 deliveries a second.

:::

---

### Step 5: Fan-out on write, and what goes in the pigeonhole

Posting now does two things: store the post once, then push its id into the feed of every
follower.

```python
def publish(post):
    posts.insert(post)                       # one row, the real post

    # The slow part never happens in the request. The user's POST returns
    # as soon as the post itself is durable; delivery is a job.
    queue.publish("fanout", {"post_id": post.id, "author": post.author_id})


def fanout_worker(job):
    for follower_id in follows.of(job["author"]):
        redis.lpush(f"feed:{follower_id}", job["post_id"])
        redis.ltrim(f"feed:{follower_id}", 0, 799)
```

Reading is now one operation instead of five hundred:

```text
LRANGE feed:me 0 19
  -> 20 post ids
MGET post:9087 post:9031 ...
  -> the posts themselves
```

Three decisions are hiding in those few lines and all three are worth saying out loud.

:::decision

The inbox holds post **ids**, not copies of the post.

Two hundred million inboxes holding a full copy of a post is two hundred million copies
of the same text. Ids are eight bytes, so an 800 entry feed is about 6 KB per user, and
the post itself is stored exactly once and cached exactly once.

*Cost:* reading a feed is two round trips rather than one. The second is an `MGET` for
twenty keys against a cache that almost certainly has them, since a post in somebody's
recent feed is by definition recent and popular.

:::

:::decision

The inbox is capped, here at 800 entries.

Nobody scrolls past a few hundred posts. An uncapped list grows without limit for every
user forever, and the users with the largest lists are the ones who read least.

*Cost:* somebody who scrolls past the cap falls off the end of the precomputed feed. That
is fine and it is Step 12: past the cap you fall back to the Step 3 query, which is slow
and correct, and almost nobody gets there.

:::

:::decision

Fan-out is a background job, not part of the POST.

The user's post is durable the moment the single `posts` row commits. Delivery to
followers takes as long as it takes, and holding the request open for it would mean a
user with more followers waits longer to publish, which is both slow and backwards.

*Cost:* delivery is eventually consistent, which Step 1 already said is acceptable, and
the queue is now on the critical path for freshness rather than correctness.

:::

<Checkpoint id="fanout-on-write" label="Precomputing the feed, and the three decisions inside the inbox" />

### Step 6, Break #2: one person ruins it

:::broke

Somebody with **100 million followers** posts.

That is one hundred million `LPUSH` operations for a single write.

```text
100,000,000 pushes
  / 100,000 per second
  = 1,000 seconds
  = about 17 minutes
```

Which is bad in three separate ways.

**The post arrives at wildly different times.** The first follower sees it immediately
and the last sees it seventeen minutes later, which is visible and strange when people
are replying to each other.

**It blocks everybody else.** Those pushes are in the same queue as everyone's. While a
celebrity is fanning out, an ordinary user's post waits behind it, so one account's
activity degrades the product for people who have never heard of them.

**It is worst exactly when it matters most.** During a big event several large accounts
post at once, which is also when traffic peaks and when everybody is looking.

:::

This is the heart of the question, and the shape of the answer is worth stating before
the mechanism: **the two strategies from Step 3 and Step 5 have opposite failure modes,
so use each one where it is strong.**

Fan-out on write is wrong when one post has a vast number of readers. Fan-out on read is
wrong when one reader follows a vast number of authors. Almost nobody follows a hundred
million people, so the read side was never the problem; the write side is.

:::decision

A hybrid. Fan out on write for ordinary accounts, and on read for large ones.

Pick a threshold, say **100,000 followers**. Below it, push to inboxes as in Step 5. Above
it, write nothing, and let readers pull that author's recent posts at read time and merge.

*Cost:* every feed read now does a little work again, and the system has two code paths
for the same feature, which is two things to keep correct. The threshold is also a knob
somebody has to own, and an account can cross it overnight.

:::

---

### Step 7: The hybrid at read time

```python
def feed(user_id, limit=20):
    # The precomputed part: one lookup, already merged and sorted.
    ids = redis.lrange(f"feed:{user_id}", 0, limit * 2)

    # The pulled part. A user follows a handful of large accounts, not
    # hundreds, so this is a small scatter rather than the Step 4 one.
    for celebrity in follows.celebrities_of(user_id):
        ids += recent_posts_of(celebrity, limit)

    posts = cache.mget(ids)
    return sorted(posts, key=lambda p: p.id, reverse=True)[:limit]
```

The reason this works is a fact about the graph rather than about the code: **a user
follows only a few large accounts**. The expensive pull is over maybe five authors, not
five hundred, so it costs a handful of lookups against keys that are in cache because
millions of other people are reading them at the same moment.

One detail that looks like a nitpick and is not. The merge sorts by **post id**, not by
timestamp. Give ids a time-ordered generator such as Snowflake, where the high bits are a
millisecond timestamp, and sorting by id is sorting by time with no clock-skew argument
between servers and no two posts ever comparing equal.

---

### Step 8: Ranked feeds, in one paragraph

If the feed is ranked rather than chronological, nothing above changes and one thing
after it does. Fan-out still assembles the **candidate set**, which is what the inbox
really is, and ranking is a scoring pass over those few hundred candidates at read time.
Saying this correctly is worth a lot in an interview, because the common mistake is
believing that ranking replaces fan-out. It sits on top of it: you cannot rank posts you
have not gathered.

<Checkpoint id="the-hybrid" label="The celebrity, and doing each strategy where it is strong" />

### Step 9, Break #3: most of that work is delivered to nobody

:::broke

Of a user's 200 followers, how many opened the app today?

On any real product the answer is a minority. The rest are dormant accounts, people who
check weekly, and users who left two years ago and never deleted anything. Every one of
them still has an inbox, and every one of those inboxes is still written to, 400 million
times a day.

If 70% of followers are inactive, then **most of the 800,000 deliveries a second are
writes nobody will ever read**. It is the largest single cost in the system and its
product value is zero.

:::

:::decision

Fan out only to recently active users, and rebuild the rest on demand.

Keep a set of users seen in the last week or month. Fan-out skips anybody not in it. When
a dormant user returns, their inbox is cold, so build it once with the Step 3 query,
store it, and they are back on the fast path.

*Cost:* a returning user's first feed load is slow, measured in hundreds of milliseconds
rather than tens. That is a good trade: it is one request, after an absence of weeks, for
somebody whose expectations are already low.

:::

This is the decision with the largest number attached to it on the whole page, and it is
the one candidates almost never reach. **The cheapest work is the work you do not do.**

---

### Step 10: Following someone new

Your inbox is precomputed, so following somebody does not retroactively put their old
posts into it.

Three honest options, and the interesting part is that the right one is the laziest.

**Backfill their recent posts into your inbox** at follow time. Correct and immediate, and
it is a burst of writes on a user action, which is the thing Step 5 tried to get away
from.

**Do nothing.** Their posts appear from now on. Simple, and completely acceptable for a
chronological feed, because new posts arrive within seconds anyway.

**Merge at read time for a while**, treating a newly followed account like a celebrity for
the first few minutes, then letting fan-out take over naturally.

Unfollowing is the mirror and it is easier: leave the stale ids in the inbox and drop them
at read time, which Step 11 has to do anyway.

---

### Step 11: Deletes, blocks and privacy, at read time

A post is deleted after it has been copied into two hundred million inboxes. You are not
going to go and find them.

So you do not. **The inbox holds ids, and ids are hints.** The read path fetches the
posts, and anything deleted, from a blocked account, or now private simply does not come
back and is dropped from the result.

This is the second time the ids-not-copies decision from Step 5 has paid for itself, and
it is worth noticing out loud that the two payoffs were not the reason it was made. That
happens a lot in design: the decision that keeps being convenient is usually the one that
kept a single source of truth.

The cost is that twenty ids can yield fewer than twenty posts, so the read path has to
over-fetch, which is why Step 7 asks for `limit * 2`.

:::decision

Permission and deletion are enforced on the way out, never on the way in.

*Cost:* work on every read, which is the side we spent the whole page moving work away
from. It is unavoidable: the alternative is rewriting history in millions of inboxes
every time somebody blocks somebody, and that is both slower and racy.

:::

<Checkpoint id="waste-and-rules" label="The work that reaches nobody, new follows, and deletes" />

### Step 12: Pagination that does not repeat or skip

`LIMIT 20 OFFSET 40` is wrong on a feed, and it is wrong in a way users notice.

New posts arrive between page one and page two. Offset counts from the top of a list that
has grown, so everything shifts down and the reader sees posts they have already read.
Delete a post instead and the shift goes the other way, silently skipping one.

Use a **cursor**: the id of the last post you returned.

```text
page 1: newest 20
        last id = 9087
page 2: the 20 posts
        with id < 9087
```

Because ids are time-ordered from Step 7, "older than this id" is exactly "older than
this post", and the answer is stable no matter what has been written since. The cursor is
also opaque and cheap, and it works identically against the inbox list and against the
fallback query past the cap.

---

### Step 13: The data model

```sql
-- The post itself, stored exactly once, sharded by author so an author's
-- own timeline is one shard's worth of work.
create table posts (
  id         bigint primary key,   -- Snowflake: time-ordered, so sorting by
  author_id  bigint      not null, -- id is sorting by time with no clock
  body       text        not null, -- skew to argue about
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index posts_by_author on posts (author_id, id desc)
  where deleted_at is null;

-- The graph, stored twice on purpose: once to answer "who follows me",
-- which fan-out needs, and once for "who do I follow", which the celebrity
-- pull and the cold rebuild need. Two indexes over one logical edge.
create table follows (
  follower_id bigint      not null,
  followee_id bigint      not null,
  created_at  timestamptz not null default now(),
  primary key (follower_id, followee_id)
);

create index follows_by_followee on follows (followee_id, follower_id);

-- Denormalised, because fan-out has to know whether an author is a
-- celebrity on every single post and cannot count rows to find out.
create table author_stats (
  author_id      bigint primary key,
  follower_count bigint not null default 0,
  is_large       boolean generated always as
                   (follower_count >= 100000) stored
);
```

The inbox itself is not in the database. It is a capped list per user in Redis, it is
**derived state** rather than a source of truth, and the fact that it can be rebuilt from
`posts` and `follows` at any time is what makes everything in Steps 9 and 10 safe.

---

### Step 14: The final design

```text
POST a post
  |
  store one row in posts
  |
  return to the user
    (durable, done)
  |
  queue a fanout job
  |
  author large?
    yes -> nothing; readers pull
    no  -> each ACTIVE follower:
             LPUSH feed:<id>
             LTRIM to 800

GET the feed
  |
  LRANGE feed:me
    -> precomputed ids
  +
  recent posts of the few
  large accounts I follow
    -> pulled ids
  |
  merge, sort by id desc
  |
  MGET the posts from cache
  |
  drop deleted, blocked,
  private
  |
  20 posts + a cursor
```

The shape to notice is that **the same merge happens in both designs**; the hybrid simply
does the cheap nine tenths of it in advance and leaves the expensive tenth, the handful of
huge accounts, until somebody actually asks.

---

### Step 15: What this does not cover

**Ranking.** Named in Step 8 and genuinely a different problem, with its own training
pipeline, feature store and feedback loop.

**Media.** Images and video are an upload pipeline, a transcoding farm and a CDN, none of
which is in the feed's critical path except as a URL.

**Multiple regions.** The inbox is in one region's Redis. Going global means either
replicating inboxes or rebuilding them per region, and the follow graph crosses regions
in a way the posts do not.

**The thundering herd on a celebrity post.** A hundred million people fetching the same
post id within a minute is a cache stampede with a famous name, and the
[caching page](../sd-essential/2-caching-strategies) has the defences.

**Abuse, spam and moderation**, which on a real feed is a larger engineering effort than
everything above.

---

### Step 16: The mental model

**Count the deliveries, not the requests.** 5:1 reads to writes says this is a small
problem. Two hundred followers per post says it is eighty billion deliveries a day. The
second number is the one the design is about.

**Both designs do the same merge; they differ on when.** Fan-out on read does it per
visit, fan-out on write does it per post. Neither is correct in general, and the ratio
between readers per post and authors per reader is what decides.

**The two failure modes are opposite, so use both.** Writing fails on an author with
enormous reach; reading fails on a reader with enormous reach. Nobody follows a hundred
million people, so the hybrid pulls for the handful of accounts where the write side
breaks and pushes for everything else.

**The inbox holds hints, not truth.** Ids rather than copies meant one place to store a
post, one place to cache it, and no history to rewrite when something is deleted, blocked
or made private. One decision, paid back three times.

**Make the id carry the time.** Time-ordered ids turn merging, sorting and cursor
pagination into comparisons on a single integer, and remove every argument about clock
skew between servers.

**The cheapest work is the work you do not do.** Most of the fan-out in the obvious
hybrid goes to people who will not open the app this month. Skipping them and rebuilding
on return is the largest single saving available, and it costs one slow request from
somebody who has been away for weeks.

<Checkpoint id="mental-model" label="The final design and the mental model" />
