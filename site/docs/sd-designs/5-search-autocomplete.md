---
id: 5-search-autocomplete
title: "Design Search Autocomplete"
description: "A system design interview worked one decision at a time: why a prefix index is not enough, why the answer must be precomputed at every node, and why the suggestion box is a different system from the search engine behind it."

sidebar_position: 5
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>

---

### How to read this page

The design at the bottom is not the answer. The answer is the order the decisions were
made in, and what each one cost.

> **If you are revising the night before**, read Steps 2, 4, 6 and 8, then the final
> design in Step 11. That is the spine: notice the request rate is a multiple of the
> search rate, notice a prefix index still has to rank what it found, notice the ranking
> has to be precomputed at every node, and notice the structure you precomputed is
> immutable.

This is the smallest question here where the **latency budget decides the architecture**
rather than the data volume. The corpus is tiny by system design standards. The deadline
is what makes it hard.

Two things it leans on rather than repeating:
[inverted indexes and search](../sd-essential/10-inverted-indexes-and-search) and
[caching strategies](../sd-essential/2-caching-strategies).

---

### Picture it

A receptionist who has worked in the same building for twenty years.

You walk up and say "I'm here to see Sa...", and before you finish she says "Sandra, third
floor, she's expecting you."

She did not search anything. She did not consider all four thousand people in the
building whose names begin with Sa. She knows, because she has been asked ten thousand
times, that when somebody standing at this desk says "Sa" they almost always mean Sandra.

Now imagine replacing her with a clerk who has a complete, perfectly indexed staff
directory and no memory of anything.

"Sa" sends him through four thousand records. He is thorough, and he is slow, and by the
time he has a list you have typed three more letters and thrown his answer away. Worse,
he hands back Saanvi, Sabah, Sachin, Sadia, alphabetically, because nothing in a sorted
directory knows that Sandra is the one people mean.

**The receptionist is not searching. She is remembering an answer she prepared earlier.**
That is the entire design, and the rest of this page is about where the preparation
happens and what it costs.

---

### Step 1: Pin down what we are building

Autocomplete looks like a small version of search and it is not. Three properties pull it
somewhere else.

**The deadline is brutal.** The suggestion must appear before the user types the next
character. A reasonable typist produces a keystroke every 150 to 200ms, so a round trip
over 100ms feels broken, and at that point the feature is worse than nothing because it
flickers.

**It must be wrong cheaply rather than right slowly.** If we miss a suggestion, the user
finishes typing and searches. Nobody notices. If we take 400ms, every single user notices.
This is the opposite of the trade-off a search engine makes, and saying so early is worth
a lot.

**The corpus is small and the traffic is not.** We suggest from popular **queries**, not
from documents. There might be ten million distinct queries worth suggesting, which is
nothing. But every keystroke is a request.

Scope: top ten suggestions for a prefix, ranked by popularity, updated daily, English
only. Out of scope for now and worth naming: personalisation, typo tolerance, and
instant freshness.

---

### Step 2: The numbers, before the boxes

Ten million searches a day:

$$\frac{10^7}{86400} \approx 116 \text{ searches/second}$$

But the suggestion box is queried per keystroke, and an average query is about 20
characters. Even if the client only asks after the third character and debounces a little,
call it 6 requests per search:

$$116 \times 6 \approx 700 \text{ requests/second}$$

:::decision

Autocomplete receives roughly **six times the traffic of search itself**, at a latency
budget roughly **twenty times tighter**.

That ratio is why this is a separate system rather than an endpoint on the search
cluster. Sharing infrastructure would mean the cheapest, least valuable request
type setting the capacity and the tail latency for the most valuable one.

*Cost:* a second system to build, deploy and keep in sync with the first.

:::

Now the data. Ten million distinct queries, average 20 bytes, is 200MB of raw strings.
With a trie and precomputed answers it will multiply, but the headline is that **this
fits in memory on one machine**, and recognising that early prevents a great deal of
unnecessary architecture.

<Checkpoint id="scope-and-numbers" label="Why the traffic is a multiple of search and the corpus fits in RAM" />

---

### Step 3: The obvious design, and how far it gets

```sql
SELECT query, popularity
  FROM queries
 WHERE query LIKE 'sa%'
 ORDER BY popularity DESC
 LIMIT 10;
```

This is better than people expect. Unlike the leading-wildcard query in the
[search essential](../sd-essential/10-inverted-indexes-and-search), `LIKE 'sa%'` **can**
use a B-tree index, because every row starting with `sa` is one contiguous range.

So the database finds the range quickly. Then it has to sort it.

For a prefix like `sandringham` the range holds a handful of rows and this is fast. For
`s` the range holds perhaps a million rows, and the database must read all of them to find
the ten with the highest popularity, because the index is sorted by **query**, not by
popularity.

And `s` is not a rare case. It is the most common case, because every search passes
through its own first letter. **The work is largest exactly where the traffic is
heaviest.**

A composite index does not save it either: an index on `(query, popularity)` is still
ordered by query first, so the top ten by popularity within a prefix still requires
scanning the prefix.

---

### Step 4, Break #1: ranking is the cost, not finding

:::broke

Measure the simple design and the latency distribution is bimodal.

Long prefixes: 2ms. Short prefixes: 300ms and a million rows read.

Now add the traffic pattern. Those short prefixes are the first keystrokes of every single
search, so the slow case is not the tail, it is the majority. The p50 is bad, not just the
p99.

And this is an expensive kind of bad: a million-row scan at 700 requests a second is
enormous database load for a feature that is supposed to be a nicety.

:::

The realisation is that **finding the matches was never the problem**. The index did that
in microseconds. Choosing the best ten out of them is the problem, and it is a problem the
database must solve from scratch on every single request, for a prefix it has already been
asked about a thousand times today.

:::decision

Precompute the answer for every prefix.

There are not many prefixes worth serving. Ten million queries of twenty characters have
at most two hundred million prefixes, and the overwhelming majority are rare enough to
ignore. For every prefix we care about, store the top ten completions, already ranked.

A request becomes a lookup, not a search.

*Cost:* the answers are stale between builds, and we now own a build pipeline. Step 8 is
about that.

:::

---

### Step 5: The trie

A hash map from prefix to top ten would work and wastes a great deal of space, because
`s`, `sa`, `san`, `sand` each store their own full copy of the strings.

A **trie** stores each character once. The path from the root to a node spells the prefix,
and the node holds the top ten completions for it.

```
        (root)
          │
          s ─── top10: [sandra, samsung, spotify, ...]
          │
          a ─── top10: [sandra, samsung, saturn, ...]
          │
    ┌─────┴─────┐
    n           m
    │           │
    d           s
    │           │
  [sandra..] [samsung..]
```

The lookup is now: walk one character per level, read the list at the node you land on,
return it. For a prefix of length $p$ that is $O(p)$ pointer hops and no search at all,
which at $p = 5$ is a handful of memory accesses.

Two refinements worth mentioning. A **radix tree** collapses chains of single-child nodes,
so `sandringham` is one node rather than eleven, which matters because most of a trie is
long thin chains. And a **finite state transducer**, which is what Lucene uses, shares
suffixes as well as prefixes and compresses the whole structure dramatically.

<Checkpoint id="the-trie" label="Why the answer is precomputed per prefix, and the trie that stores it" />

---

### Step 6, Break #2: the top ten at every node is expensive to build

:::broke

Storing ten strings at every node multiplies the data enormously. Two hundred million
nodes times ten completions times twenty bytes is 40GB, and we started with 200MB.

It is also slow to build naively. Computing the top ten at a node by walking its entire
subtree means that the root's computation walks the whole trie, the next level walks it
again between them, and so on. That is $O(n \times \text{depth})$ over ten million
entries, repeatedly.

:::

Three fixes, and together they bring it back to something that fits.

**Store references, not strings.** Each node holds ten integer IDs into one array of query
strings. Ten 4-byte IDs is 40 bytes per node rather than 200, and the strings exist once.

**Prune aggressively.** Prefixes below some popularity threshold do not need precomputed
answers. Nobody types `xqz`, and if they do, falling back to a slower path for that one
request is fine. Pruning the long tail removes the large majority of nodes.

**Build bottom-up, once.** A leaf's top ten is its own completions. A node's top ten is a
merge of its children's top tens, which is a merge of a few already-sorted lists of ten.
This is a single post-order traversal, $O(n)$ overall, and this is the detail interviewers
are hoping for because it is the difference between a build that takes minutes and one
that takes hours.

The merge works because of a property worth stating explicitly: **the top ten for a prefix
is always drawn from the union of the top tens of its children.** If a completion is not
in the top ten of the child it belongs to, it cannot be in the top ten of the parent,
which contains that child's whole set.

<Checkpoint id="top-k" label="References instead of strings, pruning, and the bottom up merge that makes the build linear" />

---

### Step 7: Serving it

The trie is read-only and fits in memory, which makes the serving tier pleasantly dull.
Every node holds a full copy, requests go to any node, and scaling is adding machines.

The client does work too, and it is not optional at this latency.

**Debounce**, perhaps 50ms, so a fast typist generates one request rather than six.

**Do not start at one character.** Three is typical: a one-character prefix is nearly
useless as a signal and is the most expensive request we serve.

**Cache in the browser.** If the user types `sand` then backspaces to `san`, the answer
for `san` is already there and no request should be made at all.

**Drop stale responses.** Requests race, and a response for `sa` arriving after the
response for `sand` must be discarded or the box will flicker backwards. Tag each request
with its prefix and ignore anything that is not the current one.

A CDN or edge cache in front is unusually effective here, because short prefixes are both
the most expensive and the most repeated. Caching the top few thousand prefixes at the
edge absorbs a large share of traffic before it reaches any server of ours.

---

### Step 8, Break #3: the data moves and the structure does not

:::broke

Something happens in the news. A name nobody searched for yesterday is now the most
common query in the country, and our suggestions do not contain it, because the trie was
built last night.

The opposite case is worse. A query that was popular last week is still suggested
prominently this week, long after anybody wants it.

And we cannot simply insert into the live trie. Adding one query may change the top ten at
**every node along its path**, which means the root, and mutating a structure that is
being read by seven hundred requests a second needs locking that would destroy the latency
we built the whole thing for.

:::

:::decision

The trie is immutable and replaced wholesale, with a small mutable layer in front for
recent data.

Build a fresh trie offline from the query logs, deploy it as a new version, and switch
atomically by swapping a pointer. Readers never lock, and rollback is swapping back.

In front of it, a small overlay of queries trending in the last few minutes, computed by
a streaming job. The response merges the overlay with the trie's answer.

*Cost:* two ranking paths that can disagree, and a merge rule to write. The alternative,
a mutable concurrent trie, costs latency on every read to serve a case that matters for a
few hours.

:::

This is the same pattern as segment-based search indexes in the
[search essential](../sd-essential/10-inverted-indexes-and-search), and recognising it as
the same pattern is worth saying: **immutable bulk plus a small fresh layer** is how
nearly every read-optimised system handles updates.

For the counts themselves, the log of queries goes into a stream, a job aggregates counts
per query over a window, and the nightly build reads those aggregates. Recency weighting
matters here: a query popular today should outrank one popular six months ago, so counts
decay rather than accumulating forever.

---

### Step 9: Sharding, if the corpus grows

For ten million queries, do not shard. Say that plainly, because proposing unnecessary
distribution is a common way to lose an interview.

If the corpus grew past memory, shard by **prefix range**, not by hash. All prefixes
starting `a` to `f` on one node, and so on. A request touches exactly one shard, because
a prefix determines its shard completely.

Hashing the full query would be wrong, because the completions for `sa` would be scattered
across every shard and every request would become a fan-out and a merge. The access
pattern is prefix-shaped, so the partitioning must be too.

The hot spot is obvious and real: common first letters carry far more traffic than rare
ones. Split by observed load rather than alphabetically, and replicate the hot ranges
more heavily.

<Checkpoint id="updates-and-sharding" label="Immutable trie with a trending overlay, and why sharding is by prefix range" />

---

### Step 10: The things that make it feel good

**Typo tolerance.** Users mistype constantly. Fuzzy matching on a trie means exploring
neighbouring branches within an edit distance, which is expensive, so bound it hard: at
most one edit, and only when the exact prefix returns too few results.

**Personalisation.** The user's own recent searches are a strong signal and are cheap,
because they live on the client. Merging a local history list with the server's
suggestions gets most of the benefit with no server state at all.

**Filtering.** Suggestions are user-generated content with your brand attached. A blocklist
is mandatory, and it is one of the few places where a crude solution is the correct one.

---

### Step 11: The final design

```
 query logs ──▶ stream ──▶ aggregate counts (windowed, decayed)
                              │                      │
                              │                      └──▶ trending overlay
                              ▼                            (last few minutes)
                    ┌───────────────────┐                      │
                    │  NIGHTLY BUILD    │                      │
                    │  prune rare       │                      │
                    │  bottom-up merge  │                      │
                    │  top-10 as IDs    │                      │
                    └─────────┬─────────┘                      │
                              │ immutable trie, versioned      │
                              ▼                                │
 client ──▶ CDN ──▶ ┌────────────────────┐ ◀───────────────────┘
 debounce   edge    │  SUGGEST SERVICE   │
 min 3 chars cache  │  trie in memory    │
 local cache        │  O(prefix) lookup  │
 drop stale         │  merge overlay     │
                    └────────────────────┘
```

Read path: walk the trie, read ten IDs, resolve to strings, merge the overlay, return.
No search, no sort, no database.

---

### Step 12: What this does not cover

**Suggesting documents rather than queries.** Suggesting products or people is a different
ranking problem, usually needing the full search engine with a tight timeout rather than a
precomputed trie.

**Multiple languages and scripts.** Tokenisation, collation and input methods all change,
and languages without spaces break the prefix assumption entirely.

**Mid-word matching.** Users expect `pizza near me` to be suggested when they type `near`.
That needs an index over every word of each query, not just its start, which multiplies
the structure.

**Abuse.** Popularity is a signal that can be manufactured, and suggestions have been the
subject of real lawsuits. Treating the counts as trustworthy is naive.

---

### Step 13: The mental model

**Autocomplete is a cache of answers to questions you already know will be asked.** It is
not a search engine, and designing it like one is the mistake.

Four facts, and each forces a piece of the design.

The deadline is under 100ms and the traffic is a multiple of search, so it is a separate
system with its own capacity rather than an endpoint on the search cluster.

The expensive part is ranking rather than finding, and the ranking is identical across
requests, so it is precomputed per prefix and stored in a trie.

The naive precompute is too large and too slow, so answers are stored as IDs, rare
prefixes are pruned, and the build is a single bottom-up merge that exploits the fact that
a parent's top ten comes from its children's top tens.

And a structure optimised for reading cannot be edited, so it is rebuilt offline, swapped
atomically, and fronted by a small overlay for anything newer than the last build.

<Checkpoint id="mental-model" label="The final design and the mental model" />
