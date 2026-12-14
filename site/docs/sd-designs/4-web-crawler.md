---
id: 4-web-crawler
title: "Design a Web Crawler"
description: "A system design interview worked one decision at a time: why politeness is per host and your queue is not, why a billion URLs do not fit in a hash set, and why the crawler that never stops is the one that found a calendar."

sidebar_position: 4
sidebar_class_name: sidebar-hard
---

<span className="badge badge--danger margin-bottom--md">Hard</span>

---

### How to read this page

The design at the bottom is not the answer. The answer is the order the decisions were
made in, and what each one cost.

> **If you are revising the night before**, read Steps 2, 4, 6 and 8, then the final
> design in Step 12. That is the spine: size it, notice that politeness is per host while
> your queue is global, notice that the set of seen URLs does not fit in memory, and
> notice that some of the pages you found are not pages.

This is the first question here where the system runs forever rather than answering a
request, and that changes what "correct" means. There is no user waiting, so latency
barely matters. What matters is throughput, not being banned, and not getting stuck.

Four things it leans on rather than repeating:
[estimation](../sd-essential/1-back-of-the-envelope),
[queues and asynchronous work](../sd-essential/4-queues-and-async),
[rate limiting](../sd-essential/3-rate-limiting), and
[consistent hashing](../sd-essential/5-consistent-hashing).

---

### Picture it

A team of surveyors told to map every street in a country.

They start from a few towns they know. Walk a street, write down where it goes, and add
every junction they find to a list of places still to visit. Take the next place off the
list. Repeat until the list is empty.

That is the whole algorithm, and a first year student can write it.

Now send a thousand surveyors out at once and watch what actually happens.

Forty of them arrive at the same small village on the same morning, because every road
sign in the country points there. The village has one narrow lane and it is now blocked
by surveyors. The villagers call the police and the team is banned from the county.

One surveyor finds a hall of mirrors at a funfair. Every reflection looks like a new
corridor with new junctions. She is still in there, diligently writing down infinite
streets, and she will never come out.

Another two spend a week mapping two housing estates before realising they are the same
estate, which has two names and two sets of signs.

And after a month the first town they mapped has a new bypass, and nobody is going back,
because the list only ever grows forwards.

**The algorithm was never the problem.** Every hard part of a crawler is one of those four
situations, and the design below is four answers.

---

### Step 1: Pin down what we are building

Crawlers differ enormously depending on what the output is for, so the first move is to
ask what happens to the pages.

Assume a search index. That gives us the properties that matter.

**We want coverage and freshness, not completeness.** Finishing is not a goal and not
possible. The web is larger than the crawl budget, always, so the real question is which
pages to spend the budget on.

**We must not harm the sites we crawl.** This is the constraint that shapes the
architecture more than any other, and candidates routinely skip it. A crawler is a
distributed denial of service attack with good intentions, and the only thing separating
the two is rate limiting per host.

**Content changes, so crawling is a cycle, not a job.** The design has no end state.

Out of scope, said out loud: rendering JavaScript, logging in, paywalls, and the ranking
of what we find. Ranking is a different question and it is worth saying you know that.

---

### Step 2: The numbers, before the boxes

One billion pages a month.

$$\frac{10^9}{30 \times 86400} \approx 400 \text{ pages/second}$$

Four hundred a second sounds small, and that is the first useful surprise: the fetching
is not the hard part. A single machine can hold tens of thousands of open sockets. The
work is almost entirely waiting on the network, so this is an IO bound problem and the
fleet is sized by politeness, not by CPU.

Average page 500KB compressed to about 100KB:

$$10^9 \times 100\text{KB} = 100 \text{ TB/month}$$

That goes to object storage. Nobody is putting a hundred terabytes a month in a database.

Now the number that decides the design. Every page has perhaps 50 links, most already
seen:

$$10^9 \times 50 = 5 \times 10^{10} \text{ URL checks/month}$$

Fifty billion membership tests against a set that grows to several billion entries. At
roughly 100 bytes per URL, storing them plainly is:

$$5 \times 10^9 \times 100\text{B} = 500 \text{ GB}$$

:::decision

The crawler is not a fetching system. It is a **deduplication** system with fetching
attached.

Four hundred fetches a second is unremarkable. Twenty thousand "have I seen this?"
questions a second against a half-terabyte set is the thing that will not fit on a
machine, and every later decision is shaped by it.

*Cost:* we accept that the seen-set will be approximate rather than exact. Step 6 is
about what that costs us.

:::

<Checkpoint id="scope-and-numbers" label="What a crawler is for, and the number that shows it is really a dedup problem" />

---

### Step 3: The obvious design, and how far it gets

A queue of URLs. A pool of workers. A hash set of what we have seen.

```python
seen = set(seeds)
queue = Queue(seeds)

def worker():
    while True:
        url = queue.pop()
        html = fetch(url)
        store(url, html)
        for link in extract_links(html):
            if link not in seen:
                seen.add(link)
                queue.push(link)
```

This is correct, and it works beautifully on ten thousand pages.

It fails on ten million for four separate reasons, and the useful thing about this design
is that each failure teaches one piece of the real architecture. We will take them in the
order they actually bite.

---

### Step 4, Break #1: politeness is per host, and the queue is global

:::broke

Run that code with a thousand workers for an hour.

Links are not spread evenly across hosts. A large fraction of the web links to a small
number of popular domains, so the queue, which is in discovery order, contains long runs
of URLs from the same host.

A thousand workers pop from the front. Several hundred of them are now requesting pages
from one domain, simultaneously, with no delay.

What happens next is not a theoretical concern. You are rate limited, then served
CAPTCHAs, then blocked at the firewall, then your IP range is added to a shared blocklist
and you have lost access to that site permanently. Meanwhile a site with twenty pages and
a small server simply falls over, and somebody writes a blog post about your crawler.

:::

The requirement is one request per host every $n$ seconds, say one per second. The
problem is that the queue is ordered by **discovery**, and the constraint is per **host**,
and nothing in a single FIFO can express that.

:::decision

The frontier is not one queue. It is a set of per-host queues, plus a schedule that says
when each host may next be touched.

A worker does not ask "what is next?". It asks "which host is due?", and takes one URL
from that host's queue.

*Cost:* the frontier becomes a real piece of software with its own state, rather than a
line in a message broker. This is the single biggest structural difference between a toy
crawler and a real one.

:::

The standard shape, from the Mercator design, is two layers.

A **front queue** set holds URLs by priority. A URL's priority comes from how important
the page looks and how often it changes: a news homepage is high, a decade-old forum
thread is low.

A **back queue** set holds URLs by host, with the invariant that **each back queue
contains URLs from exactly one host**. A heap keeps the next-allowed time for each back
queue, and workers pull from whichever host is due soonest.

The result is that politeness is structural rather than enforced by checking. A worker
cannot hit a host too fast, because the data structure will not offer it the URL.

Two details worth having ready. Politeness is per **host**, not per URL, and arguably per
**IP**, since a thousand domains on one shared host is one server. And `robots.txt` may
specify a `Crawl-delay`, which overrides your default and should be cached per host so you
are not fetching it constantly.

<Checkpoint id="the-frontier" label="Why the queue has to be per host, and the two layer frontier that does it" />

---

### Step 5: Distributing the frontier

One machine cannot hold the frontier for the whole web, so it is partitioned. The
partitioning rule writes itself from the politeness constraint.

**Partition by host, not by URL.** All URLs for `example.com` live on one crawler node.
If you partitioned by URL, two nodes would hold URLs for the same host and would have to
coordinate on every fetch to stay polite, which is a distributed lock on the hot path and
is far worse than the problem it solves.

Use [consistent hashing](../sd-essential/5-consistent-hashing) on the hostname so adding a
node moves a small share of hosts rather than reshuffling everything.

This has a consequence worth naming before the interviewer does: **hosts are wildly
unequal**. One node may be assigned a domain with fifty million pages while another gets a
thousand domains with ten pages each. Virtual nodes help with the count of hosts and do
nothing about the size of them, so very large hosts need to be split deliberately, by
path prefix, with their politeness budget shared between the splits.

---

### Step 6, Break #2: the seen-set does not fit

:::broke

`if link not in seen` is the line that fails next, and it fails in two ways at once.

Five billion URLs at 100 bytes is 500GB. That is not a Python set, and it is not a hash
map on one machine.

Putting it in Redis or a database turns one line into a network round trip, and we
established in Step 2 that there are twenty thousand of these a second. At half a
millisecond each that is ten seconds of network wait per second of crawling, so it needs
dozens of machines doing nothing but answering "seen it?".

:::

Three mechanisms, layered, and the layering is the answer.

**Normalise first, because it is free and it removes most duplicates.** Lowercase the
host, drop the default port, remove the fragment after `#`, sort query parameters, strip
tracking parameters like `utm_source`, resolve `.` and `..`, and decide one rule for
trailing slashes. A large share of "new" URLs are the same page with a different parameter
order, and fixing that costs microseconds.

**Hash, do not store.** Keep a 64-bit hash of the normalised URL rather than the URL.
Five billion entries at 8 bytes is 40GB, which fits across a few machines comfortably.
Collisions at that size are rare and the cost of one is a page not crawled, which is
acceptable.

**Put a Bloom filter in front.** A Bloom filter answers "definitely not seen" or "probably
seen" in memory, with no network call. For five billion items at a 1% false positive rate
it needs about 6GB, which fits in RAM.

That filter changes the economics completely. The large majority of extracted links have
been seen before, and for those the filter answers immediately. Only the ones it says are
new, plus the 1% it is wrong about, go to the authoritative store.

:::decision

Dedup is a Bloom filter in memory, backed by a sharded store of 64-bit hashes.

The false positives are the price. A false positive means a URL we have **never** crawled
is treated as already seen and is silently skipped. At 1%, we lose about one percent of
discovered URLs, permanently and invisibly.

*Cost:* we accept losing roughly 1% of the web in exchange for not building a
fifty-machine lookup service. For a search index that is the right trade. For a crawler
that must be complete, for example one auditing a single site for a customer, it is
completely wrong and you would use an exact store.

:::

Note the asymmetry, because interviewers probe it: a Bloom filter never says "new" about
something it has seen. It only errs towards skipping. A crawler can live with that. A
system where the error went the other way, crawling things twice, would be fine too, but
no Bloom filter does that.

<Checkpoint id="dedup" label="Normalise, hash, Bloom filter, and the one percent of the web it quietly costs" />

---

### Step 7: Different URLs, same page

URL dedup catches the same address twice. It does nothing about the same **content** at
different addresses, which is extremely common: `www` and bare domains, HTTP and HTTPS,
print versions, session IDs in paths, and whole mirrors of documentation sites.

The fix is a content fingerprint. A plain hash of the bytes is nearly useless, because a
timestamp or a rotating advert changes one byte and the hash entirely.

**SimHash** is the usual answer. It produces a fingerprint where similar documents get
similar values, so near-duplicates are found by looking for fingerprints within a small
Hamming distance. Shingling with MinHash is the other standard choice.

The practical cheap win first: honour `rel="canonical"`. Many sites tell you which URL is
the real one, and believing them removes a large share of duplicates for the cost of
reading a tag.

---

### Step 8, Break #3: some of these are not pages

:::broke

A worker has been fetching from `shop.example.com/calendar` for eleven hours.

Each page is a month view. Each month view links to the next month. There are infinitely
many months, every one has a distinct URL, every one is genuinely new, and the crawler is
correct to keep going. It will keep going forever.

The same shape appears as faceted navigation, where `?colour=red&size=9&sort=price` has
every permutation as its own URL, and as a mistyped relative link producing
`/a/b/a/b/a/b/...` without limit.

This is a **crawler trap**, and it is not an edge case. Hitting one is the normal
experience of running a crawler for a week, and the budget it consumes comes directly out
of crawling real pages.

:::

No single rule catches them, so the defence is several cheap limits that each bound the
damage.

**Depth.** Count links from the seed and stop at perhaps 20. Real content is rarely deeper.

**Per-host page cap.** A budget per host per cycle. The calendar still eats the budget,
but only that host's share of it.

**URL shape limits.** Reject absurd lengths, more than a handful of query parameters, and
any path with a repeating segment pattern.

**Near-duplicate detection feeding back.** This is the good one. If the last fifty pages
from a host were all near-duplicates by SimHash, the pattern is probably generated, so
lower that host's priority sharply. The trap detects itself.

**`robots.txt`.** Many sites disallow `/calendar` and `/search` precisely because they
know. Obeying it is both polite and self-interested.

<Checkpoint id="traps" label="Why a correct crawler runs forever, and the five cheap limits that stop it" />

---

### Step 9: Fetching, and the two surprises in it

Fetching is the simple part, with two things that catch people.

**DNS is a bottleneck and nobody expects it.** Every new host needs a resolution, resolvers
are slow relative to everything else, and standard library resolvers are often blocking.
A crawler needs its own async resolver with an aggressive cache. This detail is a strong
signal in an interview because it only occurs to people who have built one.

**`robots.txt` is per host, and fetching it per URL would be absurd.** Cache the parsed
rules per host with a TTL of a day, and treat a failure to fetch it as permission to crawl
cautiously rather than as a block, which is what the convention expects.

Beyond that: a hard timeout per request, a cap on response size so a 2GB file does not
occupy a worker for an hour, a cap on redirect chains, and `Accept-Encoding: gzip`, which
cuts bandwidth by about five times for text.

---

### Step 10: Storage, and what the pipeline looks like after the fetch

Raw HTML goes to object storage, keyed by content hash, which deduplicates identical
bytes automatically. Metadata goes to a database: URL, fetch time, status, content hash,
page priority, next crawl time.

The parsed output, meaning extracted links and extracted text, goes onto a queue. **The
fetcher does not parse.** Parsing is CPU bound and fetching is IO bound, so mixing them
means one pool sized wrongly for both, and a slow parse blocking a socket that could be
downloading.

That separation also makes reprocessing possible. Improve the parser and you re-run it
over stored HTML without re-crawling anything, which matters because re-crawling is the
expensive and impolite part.

---

### Step 11: Recrawling, which is the part that makes it a system

A crawler that visits each page once is a one-off script. A search index needs pages
revisited, and the budget for revisits competes directly with the budget for discovery.

Recrawl frequency should be **estimated per page from observed change**. Fetch a news
homepage and find it different every time, so crawl it hourly. Fetch an archived page
five times and find it identical, so back off to monthly, then quarterly. This is the
same adaptive shape as exponential backoff and it is worth naming as such.

Two cheap mechanisms make the revisit nearly free when nothing changed. Send
`If-Modified-Since` or `If-None-Match` and accept a 304, which costs one round trip and no
body. And read `Last-Modified` and sitemap `lastmod` hints, which many sites publish
accurately.

The priority queue in the frontier now holds both new URLs and due-for-recrawl URLs,
competing on one scale. That is the right model: a stale important page is worth more than
a fresh unimportant one.

---

### Step 12: The final design

```
seeds ──▶ ┌────────────────────────────────┐
          │  FRONTIER  (sharded by host,   │
          │  consistent hashing)           │
          │                                │
          │  front queues: by priority     │
          │  back queues:  one per host    │
          │  heap:         next-allowed    │
          └───────────────┬────────────────┘
                          │ one URL from a host that is due
                          ▼
          ┌────────────────────────────────┐
          │  FETCHERS   (IO bound, async)  │
          │  robots cache · DNS cache      │
          │  timeouts · size caps · gzip   │
          └───────────────┬────────────────┘
                          │ raw HTML
          ┌───────────────┴────────────────┐
          ▼                                ▼
    object storage                   parse queue
    keyed by content hash                  │
                                           ▼
                            ┌────────────────────────────┐
                            │  PARSERS   (CPU bound)     │
                            │  extract links and text    │
                            │  SimHash fingerprint       │
                            └──────┬──────────────┬──────┘
                                   │              │
                        extracted links      text ──▶ index
                                   │
                                   ▼
                        ┌────────────────────────┐
                        │  DEDUP                 │
                        │  normalise             │
                        │  Bloom filter (RAM)    │
                        │  sharded hash store    │
                        └──────────┬─────────────┘
                                   │ genuinely new
                                   └──▶ back to FRONTIER
```

The loop is the system. Everything else is a defence against one of the four things that
go wrong.

---

### Step 13: What this does not cover

**JavaScript rendering.** A large share of the modern web renders client-side, and this
design fetches HTML and sees an empty div. Real crawlers run a headless browser for a
subset of pages, which costs roughly a hundred times more per page, so deciding which
pages deserve it is its own problem.

**Ranking.** We decided priority crudely. Real systems use link graph signals such as
PageRank, which requires the whole graph and is a batch computation outside this loop.

**Adversarial content.** Cloaking, where a site serves different content to crawlers, and
spam farms built to be crawled. Both are large ongoing problems rather than design
decisions.

**Legal and ethical limits** beyond `robots.txt`: terms of service, copyright, and
personal data. Worth one sentence in an interview, because it shows the constraint is not
only technical.

---

### Step 14: The mental model

**A crawler is a politeness scheduler wrapped around a dedup service.** Fetching is the
easy part and nearly everyone leads with it.

Four facts, and each one forces a piece of the design.

The constraint is per host and the queue is per discovery, so the frontier has to be
per-host queues with a schedule, and partitioning has to be by host so politeness never
needs coordination.

The seen-set is too big to be exact, so it becomes a Bloom filter over hashes and you
knowingly lose about one percent of the web.

Some pages are generated without limit, so the crawler needs several cheap bounds, and the
best one is letting near-duplicate detection feed back into priority.

And the work never finishes, so recrawl frequency must be learned from observed change
rather than fixed, with conditional requests making the common case nearly free.

<Checkpoint id="mental-model" label="The final design and the mental model" />
