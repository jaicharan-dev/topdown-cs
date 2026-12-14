---
id: 9-video-streaming
title: "Design a Video Streaming Service"
description: "A system design interview worked one decision at a time: why transcoding must be split before it is parallelised, why one bitrate cannot serve a changing network, and why the cache hit ratio is the entire economics of the business."

sidebar_position: 9
sidebar_class_name: sidebar-hard
---

<span className="badge badge--danger margin-bottom--md">Hard</span>

---

### How to read this page

The design at the bottom is not the answer. The answer is the order the decisions were
made in, and what each one cost.

> **If you are revising the night before**, read Steps 2, 4, 6 and 8, then the final
> design in Step 11. That is the spine: notice that egress is the only number that
> matters commercially, notice that a two hour video cannot be transcoded as one unit,
> notice that the player picks the quality rather than the server, and notice that the
> cache hit ratio decides whether the business works.

This is the question where **the bytes are so large that every instinct from web
services is wrong**. A request is not 2 KB, it is 2 GB. You cannot put it in a queue, you
cannot hold it in memory, and you cannot retry it cheaply.

Three things it leans on rather than repeating:
[object storage and media](../sd-essential/9-object-storage-and-media),
[queues and async work](../sd-essential/4-queues-and-async), and
[caching strategies](../sd-essential/2-caching-strategies).

---

### Picture it

A print shop that has to turn one master film reel into copies for a thousand cinemas,
except each cinema has a different projector and some of them keep changing projector
halfway through the film.

The naive shop takes the master, copies it end to end for projector type A, then starts
again for type B. One reel at a time, one copy at a time. A two hour film takes a day,
and the shop has one machine, so the queue grows forever.

The shop that works does something different. It cuts the master into two hundred
numbered segments, hands them to two hundred machines at once, and each machine produces
every projector format for its own segment. Then it writes an index card listing which
segments exist in which format and where to find them.

Now the clever part. The cinema is not sent a film. It is sent the index card, and it
fetches segment 1 in whatever format it likes, watches it, and decides for itself what to
ask for next. If its projector starts struggling, it asks for a lower quality segment 2.
Nobody back at the shop knows or cares.

**Cutting the work into segments made it parallel, and it also made the quality a
decision the cinema takes, every few seconds, without asking.** Those are the same idea,
and the rest of this page is about why one structure gave you both.

---

### Step 1: Pin down what we are building

Two systems that share a name and almost nothing else:

- **Video on demand.** Upload, process, store, serve forever. YouTube, Netflix. The
  processing is slow and offline and nobody minds.
- **Live.** Ingest and serve within seconds. No time to process anything carefully, a
  completely different latency budget, and a different set of hard parts.

They are different questions. Ask which, say why they differ, and if the interviewer does
not care, build VOD and mention live at the end, because VOD is where the interesting
pipeline is.

The user-visible flow for VOD:

1. A creator uploads a file, possibly 50 GB, possibly over a bad connection.
2. It is processed into something streamable.
3. It becomes available, and the creator is told when.
4. Viewers watch it, starting at any point, on any device, over any network.

And the business constraint that shapes the whole design: **viewers outnumber uploads by
an enormous factor, and bandwidth out is the dominant cost**. Every architectural choice
below is about moving bytes out more cheaply.

---

### Step 2: The numbers, before the boxes

- **100 hours of video uploaded a minute.** 144,000 hours a day.
- A source file at 1080p is roughly 2 GB an hour, and some are 4K at 20 GB an hour. Call
  the average 4 GB an hour, so **576 TB of source a day** arriving.
- Transcoding produces about 5 renditions. Total output is typically 1.5 to 2x the
  source, so another **1 PB a day** stored.
- **1 billion watch hours a day.**
- Average delivered bitrate, mixing mobile and TV, call it **3 Mbps**.

Now the number that is the business:

> 1,000,000,000 hours x 3,600 seconds x 3 Mbps / 8 = **1.35 exabytes a day of egress**.

At even a tenth of a cent per GB, that is over a million dollars a day. Storage is a
rounding error next to it. Compute is a rounding error next to it.

:::decision
**Optimise for egress, and specifically for the fraction of egress that is served from
cache rather than from origin.**

A 95% CDN hit ratio and a 90% hit ratio are not a 5% difference. They are a **doubling of
origin traffic**, and origin traffic is the expensive kind.

*Cost:* this pushes you toward aggressive edge caching, which costs storage at hundreds of
locations, and toward encoding choices that trade more processing time for smaller files.
Both are worth it at this scale and neither would be at small scale, so the number is
what justifies the complexity.
:::

The other number worth having: **100 hours of video a minute needs more than 100 hours of
transcoding a minute**, because each source becomes 5 renditions. If one machine
transcodes at roughly real time per rendition, that is 500 machine-hours per minute, so
**30,000 machines** continuously. That number is why the pipeline below looks the way it
does.

<Checkpoint id="scope-and-numbers" label="Why egress dominates the economics, and why the hit ratio matters more than any other number" />

---

### Step 3: The obvious design, and how far it gets

```
upload --> app server --> transcode --> store --> serve file
```

The creator POSTs a file. A server receives it, runs ffmpeg over it into a few formats,
writes the results somewhere, and serves them over HTTP.

For a small site this is correct and you should say so. `<video src="movie.mp4">` works,
browsers support HTTP range requests so seeking works, and there is nothing wrong with
any of it until the numbers arrive.

It breaks in three places, in this order.

1. **The upload itself.** A 50 GB POST over a flaky connection fails at 94% and starts
   again. The app server is also holding that connection for an hour, so a hundred
   concurrent uploads is a hundred occupied workers.
2. **The transcode.** One machine, one file, serial. Covered in Step 4, and it is the
   interesting one.
3. **The playback.** One file at one bitrate. Covered in Step 6.

The upload has a known answer worth stating quickly rather than dwelling on: **the client
uploads directly to object storage with a presigned URL, in multipart chunks of 10 MB,
and your servers never touch the bytes.** Chunks retry individually, uploads resume,
nothing holds an application connection, and object storage assembles the parts. Then
storage emits an event and the pipeline begins.

---

### Step 4, Break #1: one file, one machine, ten hours

:::broke
A creator uploads a 2 hour 4K file. A transcoding worker picks it up and begins producing
the 1080p rendition.

High quality encoding runs at well under real time. Call it 0.5x, so the 1080p rendition
takes 4 hours. Then 720p, then 480p, then 360p, then the audio-only track. Twelve hours
later the video is live, and the creator has been staring at "processing" since
yesterday.

Worse: at hour eleven the worker's spot instance is reclaimed. There is no partial
progress, because the unit of work was the whole file. It starts again from zero.

And worst, at the fleet level: a video is an indivisible unit of work, so a single
upload's latency is bounded below by its own length, and no amount of adding machines
makes any single video faster.
:::

This is where the question turns. The insight is that **a video is not one piece of work,
it is thousands of independent pieces that happen to be stored in one file.**

:::decision
**Split the source into segments at keyframe boundaries, transcode the segments in
parallel, then stitch.**

Segments are a few seconds each, so a 2 hour video becomes roughly 1,200 of them. Each
segment is transcoded independently, into every rendition, by any available worker.

A 2 hour video with 1,200 segments and 1,000 workers finishes in the time it takes to
transcode one segment into five renditions, which is seconds. Twelve hours becomes
roughly a minute, bounded by the slowest segment rather than by the file.

The split must happen at **keyframes**, because a segment that starts mid-GOP has no
complete frame to decode from and cannot be encoded independently.

*Cost:* three real ones. Quality at the seams, because an encoder that cannot see across
a segment boundary makes worse rate control decisions there, which is why segment
boundaries are chosen at scene changes where possible. Bookkeeping, because a job is now
1,200 jobs that must all complete and be reassembled in order. And a long tail, because
the video is not done until the slowest segment is done, so one straggler holds up the
whole thing, which is why you speculatively re-run segments that are taking too long.
:::

The pipeline is a DAG, not a queue: inspect, split, transcode fan-out, per-rendition
stitch, package, thumbnail extraction, and a publish step that runs when everything else
has. Each node is retryable in isolation, which is the property the single-machine
version did not have.

<Checkpoint id="the-pipeline" label="Why a video is 1,200 independent jobs, splitting at keyframes, and the DAG that replaces the single machine" />

---

### Step 5: What comes out, and why it is shaped like that

The output is not files. It is **segments plus a manifest**.

```
video_981/
  master.m3u8            <- lists the renditions
  1080p/
    index.m3u8           <- lists this rendition's segments
    seg_0001.ts  seg_0002.ts  ...  seg_1200.ts
  720p/   ...
  480p/   ...
  audio/  ...
```

The master manifest is a few hundred bytes of text naming each rendition and its
bandwidth. The per-rendition manifest lists segments in order. The segments are a few
hundred KB each.

Two formats do this: **HLS**, originally Apple's, and **MPEG-DASH**, the standard. They
differ in details and not in shape. Modern practice packages both from the same
underlying segments using CMAF, so you store one set of media and two sets of small
manifest files.

Three consequences worth stating, because they are why the format exists:

- **Every segment is an immutable, independently cacheable object** with a unique URL.
  That is exactly what a CDN is good at, and it is the reason the hit ratio from Step 2
  is achievable at all.
- **Seeking is a manifest lookup**, not a range request into a huge file. Jump to 01:23:00
  and the player computes the segment index and fetches it.
- **The client chooses**, which is Step 6.

A detail that shows familiarity: **the segment duration is a real trade**. Short segments,
two seconds, mean faster quality adaptation and lower live latency, but more HTTP requests
and worse compression because every segment starts with a keyframe. Long segments, ten
seconds, compress better and adapt slowly. Six seconds is the common compromise and
knowing why there is a compromise matters more than the number.

---

### Step 6, Break #2: the network changed halfway through

:::broke
A viewer on a train starts a 1080p video. The player buffers 30 seconds and plays.

The train enters a cut, and available bandwidth drops from 8 Mbps to 800 Kbps. The player
is requesting 1080p segments at 5 Mbps. The buffer drains at roughly 6 seconds of video
per 10 seconds of wall clock, and about 50 seconds later the video stops to rebuffer.

The server has no idea. It is serving HTTP range requests and the network between it and
the phone is not something it can see. And the viewer leaves, because rebuffering is the
single strongest predictor of abandonment in every study anybody has published.
:::

:::decision
**Adaptive bitrate: the player picks the rendition, per segment, from the manifest.**

The player measures how long the last segment took to arrive, computes the throughput it
actually achieved, looks at how much buffer it has left, and picks the rendition for the
next segment accordingly. Bandwidth drops, the next segment is 480p, playback continues
without stopping. Bandwidth recovers, it climbs back.

The decision is made every few seconds by the device, which is the only participant that
can actually observe the network.

*Cost:* you store and transcode five renditions instead of one, so storage and compute go
up by roughly 2x. That is a direct, measurable price paid for the thing that keeps
viewers from leaving, and at the egress numbers in Step 2 it is obviously worth it.
:::

A few things worth knowing about how players actually decide, because interviewers who
have worked on this will ask:

- **Throughput-based** rules pick from recent measured bandwidth. They react fast and they
  oscillate, because one slow segment makes them drop two levels.
- **Buffer-based** rules pick from how much buffer is in hand. They are stable and slow to
  react, which is dangerous at the start of playback when the buffer is empty.
- Real players are hybrids, buffer-based once a buffer exists and throughput-based before
  then, with hysteresis so quality does not flicker every segment.

**Start-up is its own problem.** The first segment has no history to go on. Players start
at a low rendition to begin playback fast and climb within a few seconds, because time to
first frame matters more to abandonment than the quality of the first ten seconds.

<Checkpoint id="segments-and-abr" label="Segment and parallelise, manifests plus immutable segments, and why the player picks the bitrate" />

---

### Step 7: Delivery, and where the money goes

The CDN is not an optimisation here, it is the product. Everything about the output
format was chosen to make the CDN work.

**What caches well.** Immutable segment URLs with long TTLs. A segment never changes, so
`Cache-Control: public, max-age=31536000, immutable` is correct and the edge can keep it
as long as it has room. Manifests get short TTLs, seconds, because they change for live
and may be rewritten for VOD.

**The head and the tail.** Video catalogues are brutally skewed. A small fraction of
videos is most of the watch time, and millions of videos are watched once a month. The
head caches beautifully. The tail does not and never will, because a video watched twice
a month will be evicted between viewings.

That split drives a two-tier design: **edge caches** in hundreds of locations holding the
hot head, and **regional shield caches**, a handful per continent, that the edges fall
back to. A tail video missing at twelve edges in a region produces twelve origin requests
without a shield and one with it. The shield exists specifically to protect origin from
the long tail.

**Prepositioning.** For predictable demand, a show releasing at midnight, you push
segments to edges before anybody asks. This is the difference between a catalogue service
like Netflix, which knows what is coming, and a user-generated service, which does not.
Netflix famously puts hardware inside ISPs; YouTube cannot predict which upload goes
viral and relies on reactive caching plus very fast promotion of anything that starts
trending.

**Origin.** Object storage, with segments written once and read rarely. Because the CDN
absorbs 95% or more, origin sees a small fraction of total traffic, and you should say
what that fraction is in absolute terms rather than as a percentage: 5% of 1.35 EB is
still 67 PB a day, which is a very large origin.

---

### Step 8, Break #3: one video, everywhere, at once

:::broke
A video goes viral. In twenty minutes it goes from 100 views an hour to 2 million
concurrent viewers.

At the moment it starts, no edge has any of its segments. Two million players request
segment 1 within seconds. Every edge misses. Every edge requests from origin. Origin
receives hundreds of thousands of simultaneous requests for the same object.

This is a cache stampede, and the fact that the requests are for a very small number of
distinct objects makes it worse rather than better, because they all land on whichever
origin node owns those keys.
:::

:::decision
**Request coalescing at every cache tier, plus the shield tier doing the same job again.**

When an edge has 50,000 concurrent misses for the same URL, it makes **one** request to
the tier above and parks the other 49,999 on it. Nginx calls this `proxy_cache_lock`,
Varnish calls it request coalescing, every CDN has it. Then the shield coalesces the
edges' requests the same way, so origin sees one request per object per region rather
than per edge.

*Cost:* the parked requests wait for the one in flight, so a slow origin fetch is now
slow for 50,000 viewers rather than one. That is correct, because the alternative is an
origin that falls over and makes it slow for everybody, but it does mean the origin fetch
path needs a timeout and a fallback rather than being allowed to hang.
:::

The pattern worth naming: **viral content is the best case for caching and the worst case
for cache misses.** After the first few seconds the hit ratio on a viral video approaches
100%, which is the ideal. The entire problem is the first few seconds, so the fix is not
about capacity, it is about ensuring the first few seconds produce one origin request
instead of a hundred thousand.

**Sequential prefetch** helps too and is almost free: a player watching segment 12 will
almost certainly want 13, so the edge fetches ahead. Video is the rare workload where
future requests are genuinely predictable, and not exploiting that is leaving the easiest
win on the table.

<Checkpoint id="delivery" label="Two cache tiers for the head and tail, request coalescing against stampedes, and why prefetch works for video" />

---

### Step 9: Live, in one step

Live is VOD with the processing time removed, and the removal changes everything.

- **No parallel transcode.** You cannot split a stream that has not happened yet.
  Transcoding is a pipeline per rendition in real time, which means it must run at or
  above 1x, which means lower quality settings than VOD uses.
- **The manifest is a sliding window**, rewritten every segment, with a short TTL. That
  makes it the one object that cannot be cached for long, so it is a request per player
  per segment, which is a lot of small requests.
- **Latency is a product decision.** Standard HLS with 6 second segments and a 3 segment
  buffer puts you 20 to 30 seconds behind. Low-latency modes using partial segments get
  to 2 to 5 seconds. WebRTC gets under a second and gives up CDN economics to do it,
  which is why interactive video costs so much more per viewer than broadcast video.
- **No retries.** A segment that fails to encode in time is gone. VOD can retry a segment
  for ten minutes; live cannot retry at all.

The one-line version for an interview: **live trades quality, cost and reliability for
latency, and which of those you give up is the product question underneath the
architecture question.**

---

### Step 10: The final design

```
  creator
     |  presigned URL, 10MB multipart chunks, resumable
     v
  +------------------+
  | object storage   |  raw uploads
  +------------------+
     |  storage event
     v
  +---------------------------------------------------+
  | pipeline orchestrator (a DAG, not a queue)        |
  |                                                   |
  |   inspect --> split at keyframes                  |
  |                   |                               |
  |                   v  ~1,200 segment jobs          |
  |             [ transcode fan-out ]                 |
  |              1080p 720p 480p 360p audio           |
  |              speculative re-run for stragglers    |
  |                   |                               |
  |                   v                               |
  |             stitch per rendition                  |
  |                   |                               |
  |                   +--> package: HLS + DASH (CMAF) |
  |                   +--> thumbnails, preview sprite |
  |                   +--> captions, if requested     |
  |                   |                               |
  |                   v                               |
  |               publish  --> notify creator         |
  +---------------------------------------------------+
     |
     v
  +------------------+     master.m3u8 + per-rendition manifests
  | object storage   |     seg_NNNN.ts, immutable, 1 year TTL
  |    (origin)      |
  +------------------+
     ^
     |  one request per object per region
  +------------------+
  | shield caches    |  a few per continent, absorbs the long tail
  +------------------+     request coalescing
     ^
     |
  +------------------+
  | edge caches      |  hundreds of locations, holds the hot head
  +------------------+     request coalescing, sequential prefetch
     ^
     |  player fetches manifest, then picks a rendition per segment
     |  from measured throughput and buffer level
  +------------------+
  |     players      |
  +------------------+
```

In one sentence: **split the source into segments so transcoding parallelises and
playback becomes a sequence of immutable cacheable objects, let the player choose quality
per segment because only it can see the network, and spend the rest of the design
protecting origin from cache misses.**

---

### Step 11: What this does not cover

- **DRM.** Widevine, FairPlay and PlayReady mean three key systems, encrypted segments,
  license servers, and a packaging step per DRM. It is a large amount of work and it
  changes the pipeline's shape at the packaging node.
- **Codec choice.** H.264 is universal, HEVC and AV1 are 30 to 50% smaller at the same
  quality but cost far more to encode and are not supported everywhere. At our egress
  numbers a 30% reduction is worth an enormous amount of compute, which is why large
  services run multiple codec ladders and pick by device.
- **Per-title encoding.** A static bitrate ladder is wasteful: an animated cartoon needs
  far less bitrate than a sports match for the same perceived quality. Analysing each
  title and choosing its own ladder saves real money and adds an analysis stage.
- **Recommendations and search.** The thing that actually decides what gets watched, and a
  completely separate system.
- **Moderation.** Legally required, computationally enormous, and a different pipeline that
  runs alongside this one.

---

### Step 12: The mental model

**One. Egress is the business.** Storage is cheap, compute is manageable, bandwidth out is
the cost that scales with success. Every choice here, the segment format, the two cache
tiers, the codec ladder, is about serving bytes from somewhere closer and cheaper than
origin.

**Two. Segmenting solved two problems with one structure.** It made transcoding parallel,
turning twelve hours into one minute, and it made playback adaptive, because immutable
numbered segments are exactly what a player needs to change its mind every few seconds.
When one structural change answers two unrelated questions, that is usually the right
structure.

**Three. The client decides.** The server cannot see the network between itself and a
phone on a train. Pushing the bitrate decision to the only participant with the
information is not a convenience, it is the only place the decision can correctly be
made.

**Four. The tail is the expensive part.** The head caches almost perfectly and costs
almost nothing per view. Millions of rarely watched videos never cache well, and the
shield tier exists for them specifically. Design for the distribution you have, not for
the average, because in video the average describes nothing.

<Checkpoint id="mental-model" label="The final design and the mental model" />
