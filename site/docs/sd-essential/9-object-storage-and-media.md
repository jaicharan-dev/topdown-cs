---
id: 9-object-storage-and-media
title: "Object Storage and Media Pipelines"
description: "Why bytes never go through your API server, the presigned URL that lets a browser upload straight to storage, and the transcode pipeline that turns one upload into forty files"

sidebar_position: 9
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>

> **Interview Question:** "Users upload photos and videos to your product. Walk me through what happens from the moment they pick a file to the moment someone else watches it. I am particularly interested in what never touches your application servers, and why."

---

### Picture it

A warehouse and an office.

The office is small. It has clerks who know where everything is, who is allowed to see what, and what each item is called. The warehouse is enormous and knows nothing except how to keep boxes safe and hand one over when given its number.

Somebody arrives with a pallet to deposit.

The expensive mistake is to carry the pallet into the office, let a clerk inspect it, and have the clerk carry it to the warehouse. The office fills with pallets. The clerks, who were useful because they were quick, now spend their day carrying. Twenty pallets arrive at once and the office is impassable, so the people who only wanted to ask a question cannot get in either.

What should happen is that a clerk writes a numbered docket and says "take it to door 14 yourself, they are expecting you until four o'clock". The pallet goes straight into the warehouse. The office handled a piece of paper.

**The office is your API. The warehouse is object storage. The docket is a presigned URL.** Keeping bytes out of the office is the whole design, and it is the first thing to say.

---

### The proper terms

#### Object storage is not a filesystem

An object store holds immutable blobs under a flat key, with metadata, reached over HTTP. S3, GCS, Azure Blob, and MinIO if you self-host.

Four properties shape every design built on one.

**It is flat.** `photos/2026/01/cat.jpg` looks like a path and is a single key with slashes in it. Listing is a prefix scan, and it is slow and expensive at scale. If you need to list, keep an index in your database instead.

**Objects are immutable.** You replace an object, you do not edit it. There is no append and no partial write. This is why versioned keys work so well: a new version is a new key, and nothing anywhere is ever stale.

**It is cheap and it is slow.** Pennies per gigabyte per month, durability around eleven nines, and a first-byte latency in the tens of milliseconds. It is storage, not a cache, and never on a hot read path without a CDN in front.

**The metadata is not queryable.** You cannot ask it for every photo belonging to user 42. Your database holds that, and the object store holds the bytes. Getting this split wrong, by trying to make the object store the source of truth for structure, is a common and painful mistake.

#### Presigned URLs, and why the upload must bypass your API

If uploads go through your application servers, you have made every server a proxy for large files.

Work out what that costs. A 50MB video, 500 uploads a minute, is 25GB a minute, which is about 3.3 Gbit/s through your application tier. Each upload occupies a worker for its whole duration, which for a phone on a bad connection is a minute or more. By Little's Law that is hundreds of workers doing nothing but copying bytes, and they are the same workers that serve everything else. Your API falls over, and it falls over for reasons that have nothing to do with your API.

A **presigned URL** removes the problem rather than scaling it. Your server, which holds the credentials, generates a URL that encodes a specific operation on a specific key, with an expiry and a signature. The client uploads straight to the object store with it. Your server handled one small request and never saw a byte.

What you should specify when generating one, because this is where the follow-up questions go: the exact key, the HTTP method, a short expiry measured in minutes, a maximum content length so nobody uploads a terabyte, and the content type. Without the length cap, a signed URL is an open invitation.

For large files, use **multipart upload**: the client splits the file into parts, uploads them in parallel, retries only failed parts, and completes the upload with a list of part IDs. This is how a 2GB upload survives a dropped connection at 90%, and it is the reason mobile uploads work at all.

#### The database and the store disagree, and you must decide how

The upload now happens without your server's knowledge, which creates the one genuinely hard problem on this page: **your database does not know whether the upload succeeded.**

The naive flow writes a row saying the photo exists, then hands out the URL. If the upload fails, you have a row pointing at nothing, and some page somewhere renders a broken image.

The flow that works has three steps.

1. Create the row in a `pending` state and generate the presigned URL.
2. The client uploads directly, then tells your API it finished.
3. Your API verifies the object exists, reads its real size and type, and moves the row to `ready`.

Step 3 matters because step 2 is a claim from a client you do not control. Verify rather than believe.

Then two background jobs, because clients disappear. One sweeps rows that have been `pending` past their expiry and deletes them. The other lists objects with no row, which is the opposite leak, and deletes those. **Both leaks are real and both need a sweeper**, and mentioning this is the difference between describing an upload and designing one.

A more robust variant uses the store's own event notification: the object store emits an event on upload completion, which goes to a queue, which drives the transition to `ready`. Now the truth comes from the store rather than the client, and a client that uploads and immediately closes its laptop still ends up with a working photo.

#### The pipeline: one upload becomes many files

The uploaded file is almost never the file you serve. A phone photo is 12MB and nobody needs 12MB in a feed. A video in whatever codec the phone chose will not play everywhere.

So the completion event starts a pipeline, and it must be asynchronous. Transcoding a video takes minutes, and no HTTP request waits minutes.

For images, generate a handful of sizes and a modern format, strip EXIF (which contains GPS coordinates, and shipping those is a privacy incident), and write each result under a derived key.

For video the job is bigger. Transcode to several resolutions, split each into short segments, and write a manifest that lists them. That is adaptive bitrate streaming, HLS or DASH, and it is why a video degrades to a blurry picture on a train instead of stopping: the player picks a different rendition for the next few seconds based on measured bandwidth. One upload becomes dozens of files and a manifest.

Three properties this pipeline must have.

**Idempotent**, keyed on the output key, because the queue will deliver twice and transcoding twice costs real money.

**Resumable by stage**, because a four stage pipeline that fails at stage three should not redo one and two.

**Separately scaled**, because transcoding is CPU bound and bursty, and it must not share a pool with anything latency sensitive.

While the pipeline runs, the product needs an answer for "not ready yet": show the original, show a blurred placeholder generated in milliseconds, or show a spinner. Decide it, because the alternative is a broken image.

#### Serving: the CDN is not optional

Reading from the object store on every view is slow and, because these services charge for egress, expensive.

Put a CDN in front. The content is immutable, which makes caching trivial: give derived objects long cache lifetimes and never invalidate, because a change produces a new key.

For private content, the CDN needs its own signed URLs, and now you have a decision to make about expiry. Short expiries are safer and break caching, because every user gets a different URL. Longer expiries cache well and are more shareable than you might want. The usual compromise is signed cookies for a session, or an expiry measured in hours rather than seconds, chosen deliberately.

#### Lifecycle, because storage is forever

Object stores keep everything until told otherwise, and "cheap" multiplied by "forever" is not cheap.

Set lifecycle rules: move objects to colder, slower classes after a period, delete originals once derivatives exist and are verified, expire incomplete multipart uploads, which otherwise accumulate invisibly and are billed. That last one is a real bill on real systems and almost nobody mentions it.

---

### In code

The presigned upload, including the two things people leave out.

```python
import uuid, time

PENDING_TTL = 900          # 15 minutes to finish

def start_upload(user_id, content_type, size):
    if content_type not in ALLOWED_TYPES:
        raise BadRequest("unsupported type")
    if size > MAX_UPLOAD:
        raise BadRequest("too large")

    # The key is ours, never the client's filename. A
    # client-supplied key lets one user overwrite another's
    # object, and ../ in a filename is a classic.
    key = f"u/{user_id}/{uuid.uuid4()}"

    db.insert("media", {
        "key": key,
        "owner": user_id,
        "state": "pending",
        "expires_at": time.time() + PENDING_TTL,
    })

    url = store.presign_put(
        key=key,
        expires_in=PENDING_TTL,
        content_type=content_type,
        # Without a length cap the signature is an open
        # door: the client may send any size it likes.
        max_content_length=MAX_UPLOAD,
    )
    return {"key": key, "url": url}


def finish_upload(user_id, key):
    row = db.get("media", key)
    if row.owner != user_id:
        raise Forbidden()

    # Never trust the client's "I am done". Ask the store.
    head = store.head(key)
    if head is None:
        raise BadRequest("nothing was uploaded")
    if head.size > MAX_UPLOAD:
        store.delete(key)
        raise BadRequest("too large")

    db.update("media", key, {
        "state": "processing",
        "size": head.size,
        "mime": head.content_type,
    })
    queue.publish("media.process", {"key": key})


def sweep_abandoned():
    # Clients close laptops. Without this, pending rows and
    # orphaned objects both accumulate forever.
    for row in db.expired("media", state="pending"):
        store.delete(row.key)
        db.delete("media", row.key)
```

The three lines that matter are the server-generated key, the `max_content_length` on the signature, and `store.head` replacing trust in the client's claim.

---

### What they ask next

**"Why not store files in the database?"**
Because a row holding megabytes destroys the things a database is good at. Backups grow by orders of magnitude, replication lag follows the blobs, the buffer pool fills with bytes nobody queries, and you still cannot serve them through a CDN without copying them out. Keep the path and the metadata in the database and the bytes in the store.

**"How do you deduplicate identical uploads?"**
Hash the content and use the hash as the key. Two users uploading the same meme write the same key and you store one copy. Deletion then needs reference counting, because one user removing it must not break the other, and this is a case where the correctness is in the counting rather than the storing.

**"How do you handle a very large video upload from a phone?"**
Multipart. The client splits the file, uploads parts in parallel, retries individual parts, and completes with the part list. It survives a dropped connection without restarting, and the parallelism is what makes a long upload tolerable.

**"Where does virus scanning or content moderation go?"**
In the pipeline, before the object becomes publicly servable. Which means `ready` needs to mean "processed and cleared", and anything serving from the original key before that step has bypassed moderation. This is a design question, not an afterthought, and interviewers in media-heavy companies look for it.

**"The CDN is serving a stale image. How do you fix it?"**
You do not, and that is the point of the design. Derived objects are immutable and keyed by content or version, so a new image is a new URL and the old one can keep being served to anyone still holding it. Purging a CDN is slow, unreliable at scale, and avoidable by never needing it.

**The common wrong answer** is to upload through the API server. It works in development, it is the thing that falls over first in production, and the follow-up is always the same: what happens to your other endpoints while four hundred workers are copying video.

---

### Say this in the interview

*"The first thing is that the bytes never touch my application servers. If uploads go through my API, every server becomes a file proxy: a fifty megabyte video at five hundred a minute is a few gigabits a second through my application tier, and each upload holds a worker for the length of a mobile connection, so my unrelated endpoints fail too.*

*So the client asks my API to start an upload. I validate the type and size, generate a key myself rather than taking the client's filename, insert a pending row, and return a presigned URL scoped to that key, that method, a short expiry and a maximum content length. The client uploads straight to object storage. For anything large it uses multipart so a dropped connection retries one part rather than the whole file.*

*The hard part is that my database now does not know whether the upload happened. So the row starts pending, and it only becomes ready after I verify the object exists by asking the store for its size and type rather than believing the client's callback. Better still, I drive that transition from the store's own upload event through a queue, so a user who uploads and closes their laptop still ends up with a working photo. And I run two sweepers, because both leaks are real: pending rows whose upload never arrived, and objects with no row.*

*Completion publishes a job. Images get resized into a few renditions, converted, and stripped of EXIF, because EXIF carries GPS. Video gets transcoded into several resolutions, segmented, and given a manifest, which is what lets the player drop to a lower bitrate on a train instead of stalling. That pipeline has to be idempotent on the output key, because the queue will deliver twice and transcoding twice costs money, and it runs on its own CPU-heavy pool so it never competes with request serving.*

*Serving goes through a CDN, and because every derived object is immutable I can cache it effectively forever and never purge: a change is a new key. For private media I use signed CDN URLs and pick the expiry deliberately, since short ones break caching and long ones are shareable. And I would set lifecycle rules, including expiring incomplete multipart uploads, which otherwise sit there being billed and nobody ever looks at them."*
