---
id: 10-file-sync
title: "Design a File Sync Service"
description: "A system design interview worked one decision at a time: why the file is the wrong unit, why content-defined chunking survives an insert when fixed blocks do not, and why conflicts are inevitable rather than preventable."

sidebar_position: 10
sidebar_class_name: sidebar-hard
---

<span className="badge badge--danger margin-bottom--md">Hard</span>

---

### How to read this page

The design at the bottom is not the answer. The answer is the order the decisions were
made in, and what each one cost.

> **If you are revising the night before**, read Steps 2, 4, 6 and 8, then the final
> design in Step 11. That is the spine: notice that metadata and bytes are two services,
> notice that fixed size blocks collapse the moment somebody inserts a character, notice
> that offline editing makes conflicts a certainty rather than a race, and notice that
> you cannot poll a hundred million clients.

This is the question where **the client is part of the system**. Half the design runs on
a laptop you do not control, which may be offline for a week, and which will come back
with changes that conflict with changes somebody else already made.

Three things it leans on rather than repeating:
[object storage and media](../sd-essential/9-object-storage-and-media),
[consistent hashing](../sd-essential/5-consistent-hashing), and
[CAP and eventual consistency](/docs/dbms-additional/30-cap-theorem-sql-vs-nosql).

---

### Picture it

Two people editing the same paper notebook, in different cities, by post.

Each has a photocopy. Each makes changes. Each posts their copy back. Both copies arrive
at the office on Thursday, and both are different from the original and from each other.

The office could try to prevent this by requiring that only one person holds the notebook
at a time. That works and it means one of them cannot write anything for a week, which
makes the notebook useless for the thing they wanted it for.

So the office accepts both and needs a rule. Not a clever rule: a rule that always
produces an answer and never silently loses a page. The rule they settle on is that both
versions are kept, one is named "Sandra's conflicted copy", and a human decides.

Now the part about postage. When one of them corrects a single word on page 40, posting
the whole 400 page notebook back is absurd. But posting "page 40, word 12" is also wrong,
because if she inserted a paragraph on page 3, every page after it shifted, and page 40
is no longer page 40.

**The office needs a way to identify the parts of a notebook that survives an insertion in
the middle.** That is the real problem, and the rest of this page is about the two ideas
that solve it.

---

### Step 1: Pin down what we are building

A file sync service, in the Dropbox or Google Drive sense:

- A folder on a machine is mirrored to the cloud.
- Changes made locally appear everywhere else, within seconds if the machine is online.
- A machine can be offline for a week and converge correctly when it returns.
- Files are shareable, and a shared folder syncs to several accounts.
- Deleted files are recoverable, and old versions are kept.

The parts worth separating before drawing anything, because they have completely
different characteristics:

| | Metadata | File content |
|---|---|---|
| Size | Bytes | Megabytes to gigabytes |
| Operations | Many, small, transactional | Few, enormous, immutable |
| Consistency | Must be strong | Eventual is fine |
| Store | Database | Object storage |

:::decision
**Metadata and content are two separate services, and they are the first boxes on the
board.**

The metadata service owns the namespace: which files exist, their paths, their versions,
who can see them, and which chunks make up each version. It is a database and it needs
transactions.

The block service owns the bytes. Chunks are immutable, content-addressed, and stored in
object storage. It never needs a transaction because nothing is ever modified.

*Cost:* a file's existence and its bytes can disagree during the window between the two
writes. A client that learns about a new version before its chunks have finished
uploading will fetch a chunk that is not there. The fix is ordering, content first and
metadata last, which is a rule the whole design then has to respect.
:::

That ordering rule is worth stating early and keeping: **upload the bytes, then commit the
metadata.** A chunk that exists and is referenced by nothing is garbage, collectable
later. A metadata row that references a chunk that does not exist is a broken file.

---

### Step 2: The numbers, before the boxes

- **100 million users**, 20 million active on a given day.
- Average 50,000 files each, so **5 trillion file records**. That number alone rules out
  a single database.
- Average 500 GB stored per user: **50 exabytes** raw, before deduplication.
- An active user changes perhaps 100 files a day, so **2 billion file changes a day**,
  around 23,000 a second average and call it **70,000 a second at peak**.
- Each change is one or more metadata writes plus some chunk uploads.

Two observations that shape everything.

**Deduplication is enormous here, and uniquely so.** Shared folders mean the same file
exists in many accounts. Software installers, stock photos, PDFs of the same tax form,
and every file a team of 40 has in a shared folder. Real services report storing a small
fraction of the logical bytes. **Content addressing makes dedup automatic**, because two
identical chunks have the same hash and are therefore the same object, which is a strong
reason to content-address even before you consider sync.

**Most changes are small changes to large files.** Appending a row to a spreadsheet,
saving a document, a database file that an application rewrites. If the unit of transfer
is the file, you are moving gigabytes to communicate kilobytes.

<Checkpoint id="scope-and-numbers" label="Metadata and blocks as separate services, why content addressing gives dedup, and why most changes are small" />

---

### Step 3: The obvious design, and how far it gets

```
client watches folder
  on change: PUT /files/{path}  (whole file)
  every 30s: GET /changes?since=T, download anything new
```

Whole-file upload, polling for changes. This is a working product. It is roughly what
every first version of this looks like and there is nothing embarrassing about it.

It survives until one of these:

1. Somebody edits a 2 GB video project file, and the client uploads 2 GB because one
   header field changed.
2. Two devices change the same file while one is offline, and one change silently
   disappears.
3. You have 20 million clients polling every 30 seconds, which is 667,000 requests a
   second asking "anything new?", and the answer is no for almost all of them.

Each is a separate break and each has a distinct answer.

---

### Step 4, Break #1: a one byte change costs two gigabytes

:::broke
A user has a 2 GB virtual machine image in their synced folder. They boot it, which
updates a timestamp inside the file.

The client sees the file's modification time change and uploads 2 GB. Over a home
connection at 20 Mbps up, that is thirteen minutes of saturated upstream, during which
every video call in the house is unusable.

Then the same 2 GB downloads to their other two devices.
:::

The fix in outline is obvious: send only what changed. The way it is usually first
attempted is not.

**Fixed size blocks.** Split the file into 4 MB blocks, hash each, upload only blocks
whose hash changed. This works beautifully for the case above, where bytes were modified
in place, and it collapses entirely for the case below.

:::broke
The user inserts one character at the beginning of a 100 MB text file.

Every byte after position 0 has shifted by one. Block 1 is different. Block 2 is
different, because it now begins one byte earlier than it used to. Every block is
different.

The client uploads 100 MB to communicate one character, and the fixed block scheme has
told it, correctly, that everything changed.
:::

:::decision
**Content-defined chunking: let the data decide where the boundaries are, not the
offsets.**

Slide a rolling hash, a Rabin fingerprint, over the file a byte at a time. Wherever the
hash satisfies some condition, say its low 13 bits are all zero, declare a chunk
boundary. On random data that happens about every 8 KB, so chunks average 8 KB with a
minimum and maximum clamped around it.

The property this gives you is the one that matters: **a boundary's position depends only
on the bytes near it**, not on how far it is from the start of the file. Insert a
character at position 0 and the first chunk changes. Every boundary after the insertion
point is found at the same place in the data as before, so every subsequent chunk hashes
the same and is already uploaded.

One character inserted costs one chunk, about 8 KB, rather than 100 MB.

*Cost:* real ones, and an interviewer will want them. The rolling hash is a pass over
every byte of every changed file, which is CPU on the client, though it is cheap per byte
and the client is idle anyway. Chunks are smaller, so a 2 GB file has 250,000 of them and
the metadata per file grows accordingly. And the boundaries are data dependent, so
compressed or encrypted files, where a one byte change randomises everything downstream,
get no benefit at all, which is worth knowing because it means the technique helps
exactly the files people most want it to help and not the ones they least do.
:::

Chunks are then **content addressed**: the chunk's name is the hash of its contents.
That one choice gives you several things at once. Deduplication is automatic within and
across users. Chunks are immutable, so they are trivially cacheable and need no locking.
Verification is free, because re-hashing a downloaded chunk proves it arrived intact. And
"do you already have this chunk" is a key lookup, which is what makes the upload
negotiation below cheap.

The upload becomes a conversation:

```
client:  here are the hashes of my 250,000 chunks
server:  I already have all but 3 of them
client:  uploads 3 chunks, about 24 KB
client:  commits new file version = ordered list of 250,000 hashes
```

---

### Step 5: Metadata at five trillion rows

The metadata store holds, per file version, the path, size, timestamps, owner,
permissions, and the ordered chunk list. It needs transactions, because moving a folder
has to be atomic, and it is far too large for one database.

**Shard by user ID**, not by file ID. The reason is worth saying: almost every query is
scoped to one user. "List my folder", "what changed for me since T", "move this file".
Sharding by user keeps all of those inside one shard, where they can be one transaction
against one database.

Sharding by file ID would spread one user's folder across every shard and make a folder
listing a scatter-gather over the whole fleet.

**Shared folders break this**, and that is the honest complication. A folder shared
between users in different shards cannot be a single transaction. The usual resolution is
that a shared folder has its own namespace with its own home shard, and each member's
view of it is a mount point in their own namespace. Changes propagate to members
asynchronously. That means a shared folder is **eventually consistent across members**,
which is a real difference from your own files and is a thing products genuinely behave
like.

**The change log.** Every metadata mutation appends to a per-user journal with a
monotonically increasing cursor:

```
cursor 10041: file /docs/notes.txt  version 7  chunks [a3f, 91b, ...]
cursor 10042: file /img/old.png     deleted
cursor 10043: folder /archive       created
```

A client stores its cursor and asks "what has happened since 10041". This is the entire
sync protocol on the read side, and it is far better than comparing file listings:
it is incremental, it is ordered, it makes resuming after a week offline the same
operation as resuming after a second, and it makes the server stateless about clients.

<Checkpoint id="metadata-and-journal" label="Sharding by user rather than file, why shared folders break that, and the per-user cursor journal" />

---

### Step 6, Break #2: both of them edited it

:::broke
Alice and Bob share a folder. Bob gets on a plane. Both edit `budget.xlsx`.

Bob's laptop is offline for six hours. Alice saves twice. Bob saves four times. Bob lands,
and his client uploads a new version of a file whose base version is no longer current.

The naive server takes the write and `budget.xlsx` is now Bob's version. Alice's two
afternoons of work are gone, with no error, no warning, and no way to know it happened.
:::

This is the failure that loses user trust permanently, and the first thing to say is that
**it cannot be prevented**. Preventing it means locking, locking means Bob cannot work on
the plane, and working on the plane is the product.

The second thing to say is that last-write-wins by timestamp is not a solution, for a
reason worth being precise about: **the timestamps come from the clients.** Bob's laptop
clock is four minutes fast, so Bob wins every conflict he is in, forever, and nobody can
work out why.

:::decision
**Detect conflicts with version vectors, and resolve them by keeping both.**

Every file version records which version it was derived from, per device. When Bob
commits, the server compares his parent version with the current one:

- Bob's parent **is** current: a clean update. Apply it.
- Bob's parent is an **ancestor** of current: Bob is behind. Conflict.
- They have **diverged**: both edited. Conflict.

On conflict, the server does not choose. It keeps the current version as
`budget.xlsx` and writes Bob's as `budget (Bob's conflicted copy).xlsx`, and both sync to
everybody.

*Cost:* the user sees a file they did not create and must merge it themselves. That is
genuinely bad user experience and it is the right answer anyway, because the alternative
is silently deleting somebody's work. Version vectors also grow with the number of
devices that have touched a file, so they need pruning for long-lived files.
:::

Two things worth adding, because they show you have thought past the mechanism.

**Automatic merge is a per-type decision, not a system decision.** Plain text can be
three-way merged. A spreadsheet cannot, usefully. The sync layer should not try; it
should expose both versions and let an application that understands the format merge them
if it can. Google Docs solves this with operational transforms or CRDTs, which is a
genuinely different architecture where the document is a stream of operations rather than
a file, and is worth one sentence to show you know it exists.

**Deletion is the dangerous case.** Bob deletes a file offline while Alice edits it. If
delete wins, Alice's edit is gone. The safe default is that an edit beats a delete, and
deletions are soft for 30 days regardless, because a bug in this logic that deletes files
is unrecoverable and a bug that keeps too many files is an inconvenience.

<Checkpoint id="chunking-and-conflicts" label="Content-defined chunking against insertions, version vectors for detection, and why both copies are kept" />

---

### Step 7, Break #3: twenty million clients asking "anything new?"

:::broke
Clients poll every 30 seconds. Twenty million active clients is **667,000 requests a
second**, and for well over 99% of them the answer is "nothing".

You are running a large fleet of servers whose entire output is the word "no". And the
latency is still bad: a change takes up to 30 seconds to appear, so the product feels
slow despite all that traffic.

Polling faster makes the latency better and the load proportionally worse. There is no
setting of the interval that is good.
:::

:::decision
**Long-lived connections, and split the notification path from the data path.**

Each online client holds one connection to a lightweight **notification service**. The
connection carries almost no traffic: a heartbeat, and occasionally a message saying "your
cursor has moved, come and ask".

The client then fetches the actual changes from the metadata service over a normal
request. The notification is a doorbell, not a delivery.

*Cost:* you now hold 20 million open connections, which is a real operational burden: file
descriptors, memory per connection, and the fact that a deploy of that service drops 20
million connections which all reconnect at once. The reconnect storm is the part people
forget, and the answer is jittered reconnect backoff on the client plus staggered
deploys.
:::

Keeping the notification service **separate and stateless about content** is what makes
this affordable. It holds connections and routes small messages. It does not know what a
file is. A connection costs a few KB, so 20 million connections is a few hundred GB of
memory across a fleet, which is a few hundred machines doing almost no CPU work. The
metadata service, which does real work, only hears from a client when something has
actually changed.

**Polling does not go away entirely.** It becomes the fallback for clients behind
middleboxes that kill long connections, and the safety net for a missed notification. A
15 minute poll as a backstop costs almost nothing and means a dropped notification delays
a sync rather than losing it forever.

---

### Step 8: The client is half the system

Worth a step of its own, because it is where this question differs from every
server-side design and where interviewers probe for experience.

**Watching the filesystem.** Use the OS facilities, `inotify` on Linux, `FSEvents` on
macOS, `ReadDirectoryChangesW` on Windows, because scanning a 50,000 file tree
repeatedly is unacceptable. Each has limits: inotify needs a watch per directory and has
a configurable ceiling people hit, and all of them can drop events under load, so a
periodic full reconciliation scan is a necessary backstop rather than an optional one.

**Debouncing.** An application saving a file may produce a dozen events: create a temp
file, write, rename over the original. Uploading on every event uploads garbage and
intermediate states. Wait for the file to be quiet for a second or two first.

**A local database.** The client keeps its own index of path, size, mtime, chunk hashes
and the server version it last knew. That index is what makes "what changed while I was
off" answerable without hashing all 500 GB, because mtime and size filter it down to a
handful of candidates first.

**Bandwidth manners.** Saturating a user's upstream makes their video call stutter, and
they blame your product correctly. Rate limiting, with a lower default than the link can
do, is a feature.

**The ordering rule from Step 1, enforced on the client.** Upload every chunk, verify
they are all stored, then commit the version. A client killed mid-upload has left orphan
chunks, which cost storage and are cleaned up later. A client that commits first and dies
has created a file nobody can download.

<Checkpoint id="notifications-and-client" label="A notification doorbell instead of polling, and why the client needs its own index and a reconciliation scan" />

---

### Step 9: Storage, versions and garbage

**Chunks are immutable and content addressed**, so the block store is append-only. That
makes replication easy, caching easy, and corruption detectable.

**Versions are cheap.** A new version of a file is a new ordered list of chunk hashes.
Most of the chunks are shared with the previous version, so keeping 30 days of history
costs only the chunks that actually changed. This is the same insight as a git object
store and saying so is a fair comparison to draw.

**Garbage collection is the hard part.** A chunk can be deleted when no version of no
file in no account references it, and establishing that across five trillion file records
is not a query you run casually. The realistic approach is reference counting maintained
transactionally with metadata commits, with a periodic mark-and-sweep as the correctness
backstop, run against a snapshot so it does not race with live writes.

Worth stating the asymmetry: **deleting a chunk that is still referenced is data loss, and
keeping a chunk nobody references costs pennies.** Every ambiguity in a GC design resolves
toward keeping it, and a conservative GC that runs a week late is correct where an
aggressive one that is occasionally wrong is not.

**Cold storage.** The access distribution is extreme: most bytes are never read again
after they are first synced. Chunks untouched for 90 days move to an archival tier at a
fraction of the cost, with retrieval latency measured in minutes. The metadata records
the tier so a download can tell the user it is being restored rather than just hanging.

---

### Step 10: The final design

```
  client (desktop / mobile)
    - FS watcher + debounce + periodic reconciliation scan
    - local index: path, size, mtime, chunk hashes, known version
    - rolling hash -> content-defined chunks, ~8 KB average
    |
    |  1. "do you have these hashes?"      -----> block service
    |  2. upload only the missing chunks   -----> object storage
    |  3. commit version = ordered hashes  -----> metadata service
    |
    +--- long-lived connection ------------------> notification service
                                                    (doorbell only)
  +---------------------+        +------------------------+
  | metadata service    |        | block service          |
  |  sharded by user id |        |  content addressed     |
  |  transactional      |        |  immutable, dedup free |
  |                     |        |  refcounts + mark/sweep|
  |  per-user journal:  |        +------------------------+
  |   cursor -> change  |                   |
  |  version vectors    |                   v
  |  conflict detection |        +------------------------+
  +---------------------+        | object storage         |
            |                    |  hot tier / cold tier  |
            |  cursor moved      +------------------------+
            v
  +----------------------+
  | notification service |  20M connections, no content knowledge
  +----------------------+  jittered reconnect, staggered deploys
            |
            v
      other devices  --> GET /changes?since=cursor --> fetch missing chunks
```

In one sentence: **chunk by content so an insertion costs one chunk, address chunks by
hash so dedup and verification come with the naming, keep metadata transactional and
sharded by user with a per-user journal, and ring a doorbell instead of being asked
667,000 times a second whether anything happened.**

---

### Step 11: What this does not cover

- **End to end encryption.** If the client encrypts before chunking, the server cannot
  deduplicate across users, because identical plaintext produces different ciphertext per
  key. Convergent encryption recovers dedup by deriving the key from the content hash and
  leaks the fact that two users hold the same file. This is a genuine trade with no clean
  answer and it is worth naming rather than solving in an interview.
- **Real-time collaborative editing.** A different architecture entirely: the document is
  a sequence of operations, merged with CRDTs or operational transforms, rather than a
  file with versions. Mentioned in Step 6 and out of scope here.
- **Selective sync and streaming placeholders.** Showing a file in the folder without
  storing its bytes locally requires a filesystem driver, which is platform-specific
  native work and a large part of what these products actually are.
- **Permissions at scale.** Sharing a folder with 10,000 people, with nested folders
  carrying different rules, is an authorisation problem comparable in size to the sync
  problem.
- **Legal holds, retention and compliance.** Enterprise requirements that change what
  deletion even means.

---

### Step 12: The mental model

**One. The file is the wrong unit.** Everything good in this design comes from stopping
treating a file as a thing and treating it as an ordered list of chunks. Transfer,
deduplication, versioning and verification all become cheap at once, from one change of
unit.

**Two. Boundaries must come from the data.** Fixed offsets break on insertion, and
insertion is normal. A rolling hash makes a boundary a property of the bytes around it,
so edits stay local to the part of the file that was edited. This is the single idea most
worth remembering from this page.

**Three. Conflicts are certain, so plan the resolution, not the prevention.** Offline
editing means two people will change the same file, and the only choices are to block one
of them or to handle it. Detect with version vectors rather than clocks, because the
clocks belong to the clients and are wrong. Never resolve by discarding.

**Four. Do not let clients ask.** Twenty million clients politely checking whether
anything has changed is a self-inflicted load several orders of magnitude larger than the
actual work. Hold the connection, ring a bell, and let them come and ask only when there
is something to ask about.

<Checkpoint id="mental-model" label="The final design and the mental model" />
