---
id: 6-notification-system
title: "Design a Notification System"
description: "A system design interview worked one decision at a time: why the third party you deliver through sets your architecture, why a retry is a second notification, and why fan-out and delivery are two different problems that must not share a queue."

sidebar_position: 6
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>

---

### How to read this page

The design at the bottom is not the answer. The answer is the order the decisions were
made in, and what each one cost.

> **If you are revising the night before**, read Steps 2, 4, 6 and 8, then the final
> design in Step 11. That is the spine: notice that almost none of the work is yours,
> notice that a slow third party will take your whole service down with it, notice that
> every retry is a chance to send the same message twice, and notice that fan-out and
> delivery cannot share a queue.

This is the question where **most of the system is somebody else's**. You do not deliver
a push notification. Apple does, or Google does, and your design is mostly about what
happens when they are slow, when they are down, and when they accept a message and
deliver it twice.

Three things it leans on rather than repeating:
[queues and async work](../sd-essential/4-queues-and-async),
[timeouts, retries and backoff](../sd-essential/6-timeouts-retries-backoff), and
[circuit breakers and load shedding](../sd-essential/7-circuit-breakers-load-shedding).

---

### Picture it

A print shop with one counter and four couriers.

People come to the counter all day with things that need delivering. Some are urgent and
some can wait until tomorrow. The clerk takes each one, works out which courier it needs,
and puts it in that courier's pigeonhole.

The couriers are not employees. They are four separate companies, and each has its own
rules. One takes a thousand parcels an hour without complaining. One takes fourteen a
second and then starts refusing them. One is a man on a bicycle who can do about one a
second and sometimes vanishes for an hour.

Now watch what happens when the bicycle courier vanishes and the clerk keeps handing him
parcels. His pigeonhole fills. It overflows onto the floor. The floor fills, and now
there is no room at the counter, and the person at the front with something genuinely
urgent for the fast courier cannot get served, because a slow courier filled the room.

**The clerk's job is not delivery. The clerk's job is to keep one slow courier from
stopping the other three.** That is the entire design, and the rest of this page is about
where the pigeonholes live and what happens to the parcels on the floor.

---

### Step 1: Pin down what we are building

"Design a notification system" is four different systems wearing one name, and the first
thing worth doing is asking which ones are in scope.

- **Push** to a phone, through Apple's APNs or Google's FCM.
- **SMS**, through a carrier aggregator.
- **Email**, through a sending service.
- **In-app**, a list the user sees when they open the application.

They look similar from the outside and behave nothing alike. Push is fast, cheap and
unreliable in a specific way: the delivery service will take your message and tell you
nothing about whether a human ever saw it. SMS costs real money per message and is rate
limited per sending number. Email is slow, cheap, and the thing most likely to get you
classified as a spammer if you get it wrong. In-app is the only one you actually control
end to end, and it is a database write.

Worth saying out loud in an interview: **in-app is not a notification system problem, it
is a feed problem**, and if the interviewer wants that, the answer is on the news feed
page rather than this one.

What we are building: a service that other services inside the company call, which takes
"notify user 12345 that their order shipped" and turns it into the right messages on the
right channels, respecting what that user asked for, without losing anything and without
sending anything twice.

What we are not building: the templates, the marketing campaign tooling, or the analytics
that tell a product manager what the open rate was.

---

### Step 2: The numbers, before the boxes

Pick numbers and say them. The design that follows has to be a consequence of them.

- 50 million daily active users.
- 500 million notifications a day. That is ten per user, which is high but not absurd for
  a product with messaging in it.
- Average rate: 500,000,000 / 86,400, call it **5,800 a second**.
- Peak is not average. Notifications cluster around the hours people are awake and around
  events. Call peak **3x**, so **17,000 a second**.
- Channel mix: 70% push, 25% email, 5% SMS. So push peaks around 12,000 a second, email
  around 4,000, SMS around 850.
- Payload about 1 KB. Device tokens around 100 bytes, roughly 1.5 devices per user, so
  75 million tokens, under 10 GB. That fits on one machine, which matters later.

Now the number that actually decides the architecture, and it is not any of those.

**Amazon SES starts you at 14 emails a second.** A Twilio long code does about one SMS a
second. These are not your limits to tune. They are somebody else's limits, they are two
to three orders of magnitude below your peak, and no amount of horizontal scaling on your
side changes them.

:::decision
**The third party's rate limit is the design constraint, not your own throughput.**

You will spend almost no time worrying about whether your servers can handle 17,000 a
second. They can; it is a small number for a stateless service. You will spend all of
your time on what happens to the 3,000 emails a second you cannot send yet.

*Cost:* the system is mostly buffer. Most of the complexity below exists to hold work that
cannot be done right now, and to decide what to do with it when it still cannot be done
in an hour.
:::

The other number worth saying: **not all of these are equally urgent.** A two-factor code
is worthless in 60 seconds. An order confirmation can wait five minutes. A weekly digest
can wait six hours. If you treat all 500 million the same, the two-factor code queues
behind the digest, and that is a product failure that looks like an engineering one.

<Checkpoint id="scope-and-numbers" label="Why the third party's rate limit sets the architecture, and why urgency has to be a first class property" />

---

### Step 3: The obvious design, and how far it gets

Start with the design anybody would draw, because the interviewer wants to see you find
its edges rather than avoid them.

```
service --> notification API --> for each channel:
                                   call APNs / SES / Twilio
                                 write to DB
                                 return 200
```

One service. It takes the request, looks up the user's devices and preferences, and calls
the delivery providers directly, in line, before returning.

This is genuinely fine at low volume, and saying so is better than pretending otherwise.
At ten notifications a second it works, it is easy to debug, and the latency is good
because there is no queue to sit in.

It survives roughly until the first of these happens:

1. SES takes 800ms instead of 40ms. Your API's p99 goes with it.
2. SES returns a 429. You have a message, a caller waiting, and nowhere to put it.
3. One user has a notification that fans out to 10,000 recipients, and the caller's
   request is now a ten thousand message loop with an HTTP connection held open.

All three are the same shape: **the caller is coupled to the slowest thing in the chain.**

---

### Step 4, Break #1: the slow courier takes the fast one down with it

:::broke
The sending service degrades. Not down, which would be easy, but slow: responses that
took 40ms now take 4 seconds.

Your notification service has 200 worker threads. At 40ms each, 200 threads serve 5,000
requests a second comfortably. At 4 seconds each, 200 threads serve **50 a second**.

Within about four seconds of the slowdown starting, every thread is parked waiting on
email, and a push notification cannot get a thread, because threads are a pool and email
took the pool. Two-factor codes stop going out because a marketing digest provider got
slow.

Then the callers time out and retry, which doubles the arriving load against a service
that is already serving 1% of its normal rate.
:::

This is the single most important failure in the question and it is worth naming
precisely: **a shared resource turned an isolated dependency failure into a total
outage.** The shared resource was the thread pool.

The fix has two halves, and interviewers want both.

:::decision
**Get the delivery off the request path, and give each channel its own queue and its own
workers.**

The API becomes small and boring: validate, write to a durable queue, return 202. Target
under 50ms, and it stays under 50ms whatever Twilio is doing, because it never talks to
Twilio.

Then one queue per channel, with its own worker pool sized to that channel's provider
limit. Email workers blocking on a slow SES do not consume push capacity, because they
are not the same workers.

*Cost:* you have given up the ability to tell the caller "this was delivered". The 202
means "accepted", and that is a weaker promise. You now need somewhere to look up what
happened to a notification, which means a status store and an API on top of it, which is
a second system you did not have before.
:::

The per-channel split is sometimes called the bulkhead pattern, after the compartments in
a ship's hull: the hull floods, but only one compartment of it. In an interview it is
worth using the word, and worth being able to say what it costs, which is capacity. Four
pools of 50 workers cannot lend each other capacity the way one pool of 200 can. You are
trading peak efficiency for the guarantee that one failure stays in one compartment.

---

### Step 5: Queues, priority, and what happens when they fill

So we have four queues. Two things need settling.

**Priority.** A single queue per channel is not enough, because urgency differs inside a
channel. The clean answer is a small number of priority classes, each a separate queue,
with workers that drain high before low.

Three is usually right:

- **Critical**: two-factor codes, security alerts, payment failures. Seconds matter.
- **Transactional**: order shipped, message received, comment reply. A minute is fine.
- **Bulk**: digests, recommendations, re-engagement. Hours are fine.

Strict priority has a known failure: if critical never empties, bulk never runs at all.
At our volumes critical is a small fraction, so strict priority is safe, but it is worth
saying the words "starvation" and "weighted draining" to show you know the shape of it.

**Backpressure.** The queue is finite. When email is rate limited at 14 a second and
arriving at 4,000 a second, the backlog grows by 4,000 a second, and in an hour you have
14 million queued emails. You have to decide, before it happens, what gives.

- Bulk is **shed**. A weekly digest that is six hours late is worse than no digest. Drop
  it, count the drop, move on.
- Transactional is **held**. The queue grows, and that is the correct behaviour, because
  a late order confirmation is still worth sending.
- Critical is **never dropped**, and if critical is backing up you page a human, because
  something is badly wrong.

Say explicitly that dropping is a decision you made rather than something the system does
by accident. "We shed bulk at 80% queue depth" is an engineering answer. "The queue fills
up" is not.

<Checkpoint id="the-queues" label="One queue per channel per priority, why the bulkhead costs capacity, and what gets shed first" />

---

### Step 6, Break #2: the retry sent it twice

:::broke
A worker picks up "send SMS to +44 7700 900123: your code is 4417". It calls Twilio.
Twilio receives it, sends the SMS, and starts writing the response.

The connection drops before the response arrives.

The worker sees a timeout. It does not know whether the message was sent. It retries, as
it was designed to, and the user gets two SMS messages with two different codes, one of
which is now the wrong one, and your support queue gets a ticket.

Worse, the message was never acknowledged back to the queue, so after the visibility
timeout expires the queue hands it to a second worker, which sends a third.
:::

This is the part people skip, and it is where the question gets interesting.

**A timeout is not a failure. A timeout is an absence of information.** The request may
have succeeded, may have failed, or may be still running. Retrying is a guess, and at
500 million messages a day a one in ten thousand guess is 50,000 wrong guesses a day.

There is no way to make the network reliable, so the fix has to make the duplicate
harmless instead:

:::decision
**Every notification gets an idempotency key at the moment it is created, and dedup
happens at two levels.**

The key is deterministic and comes from the calling service, not from us. Something like
`order-shipped:order-98213:user-12345`. The same logical event produces the same key, no
matter how many times it is submitted.

Level one, **our side**: before sending, the worker does an atomic insert of the key into
a dedup store with a TTL of 24 hours. If the insert fails because the key is there, the
message has already been sent or is being sent, so we drop it. Redis `SET key value NX EX
86400` is one call and it is the whole mechanism.

Level two, **their side**: pass the key to the provider as an idempotency header where
they support it, which most do. Then even if our dedup store loses the key, the provider
refuses the duplicate.

*Cost:* an extra round trip to Redis on every single send, which at 17,000 a second is
real but small. And a correctness subtlety that matters: you have to claim the key
**before** calling the provider, not after. Claiming after leaves the window open for
exactly the failure we are fixing. Claiming before means that if the worker dies between
the claim and the send, the message is never sent at all.
:::

That last trade is worth sitting on, because an interviewer will push on it. You have
chosen **at most once** over **at least once** for the duration of that window. For a
two-factor code that is the right choice, because a user who gets no code taps the button
again, and a user who gets two codes is locked out by the wrong one.

If you need at-least-once instead, the claim becomes a two-phase thing: write the key
with state `sending` and a short TTL, send, then update to `sent`. A worker that finds a
`sending` key older than the timeout may retry it. You have traded a lost message for a
rare duplicate, which is the right trade for an order confirmation and the wrong one for
a code.

**There is no third option.** You cannot have both, and the interviewer is checking
whether you know that.

<Checkpoint id="dedup" label="Why a timeout is not a failure, deterministic idempotency keys, and the at-most-once versus at-least-once trade" />

---

### Step 7: Preferences, and where the fan-out happens

A notification request arrives as "notify user 12345 about event X". Turning that into
messages needs two lookups:

1. **Preferences.** Has this user turned off push for this category? Are they in quiet
   hours? What locale do they want? What is their time zone?
2. **Devices.** Which device tokens does this user have, and are any of them stale?

Both are small, both are read on every notification, and both are read far more than
written. That is a cache, and the hit rate will be high because active users get many
notifications. Preferences in Redis with a 5 minute TTL, invalidated on write, is enough.

The important design point is **where this expansion happens**. It must be between the
API and the channel queues, never inside the API.

```
API (validate, 202) --> fan-out queue --> fan-out workers --> channel queues
```

The fan-out worker is the thing that reads preferences, expands one request into N
messages across M channels, and writes each one to the right channel queue. It needs its
own queue because it is the step whose cost varies wildly, and variable cost on the
request path is the thing we removed in Step 4.

A detail worth having an answer for: **stale device tokens**. Phones get wiped, apps get
uninstalled, tokens rotate. APNs and FCM tell you when a token is dead, and if you do not
act on that you will accumulate dead tokens forever and waste a growing fraction of your
sends. The answer is that a delivery failure with a "token invalid" code deletes the
token, synchronously, as part of handling the response. It is three lines of code and
people forget it.

---

### Step 8, Break #3: one event, ten million recipients

:::broke
A celebrity with 10 million followers posts. One event arrives at the API. The fan-out
worker reads 10 million follower IDs, looks up 10 million preference records, and writes
15 million messages to the channel queues.

It is one queue message. One worker has it. The visibility timeout is 30 seconds and this
will take forty minutes.

So the queue decides the worker died and hands the same event to a second worker, which
starts fanning out the same 10 million from the beginning. Then a third. The queue is now
a machine for multiplying work, and the channel queues are receiving 45 million messages
for one post.
:::

This is the same celebrity problem the news feed has, and it is worth saying so rather
than pretending it is new. The fix is the same shape:

:::decision
**Fan-out in chunks, and make each chunk its own queue message.**

The first worker does not expand 10 million followers. It reads the follower count,
splits it into pages of 1,000 by cursor, and writes 10,000 chunk messages back to the
fan-out queue. Each chunk message says "followers 4,001 to 5,000 of post 981". Then it
acknowledges and is done, in under a second.

Each chunk is then independently processed, independently retried, and independently
idempotent, because the dedup key includes the recipient.

*Cost:* two passes over the queue instead of one, and a cursor scheme that has to be
stable while the follower list is changing underneath it. A follower added mid-fan-out
may be missed or counted twice. For notifications that is acceptable, and saying that it
is acceptable, rather than not noticing, is the difference.
:::

The pattern generalises past this question: **any queue message whose processing time
depends on data rather than being bounded by code is a message that will outlive its
visibility timeout.** Chunking is how you make processing time a property of the code.

---

### Step 9: The provider, and what to do when it is down

We have isolated the channels and we have made retries safe. One thing is left, which is
what the workers actually do when the provider is failing.

**Retry with exponential backoff and jitter.** The backoff is obvious. The jitter is the
part people leave out, and leaving it out creates a thundering herd: 4,000 workers that
all failed at the same moment all retry at the same moment, four seconds later, and the
provider that was recovering is knocked over again by a synchronised wave. Full jitter,
meaning a random wait between zero and the backoff ceiling, spreads them out.

**A circuit breaker per provider.** After enough consecutive failures, stop calling it at
all for 30 seconds. This is not for your benefit, it is for theirs: a provider that is
struggling recovers faster if you stop hammering it, and you get your workers back
instead of having them all parked on a dependency that is not going to answer.

**A dead letter queue.** After five attempts across maybe fifteen minutes, the message
stops being retried and goes to a DLQ. The DLQ is not a bin. It is a queue somebody looks
at, with alerting on its depth, because a DLQ filling up is the clearest possible signal
that something is wrong in a way retries cannot fix.

**Fallback channels, carefully.** It is tempting to say "if push fails, send an SMS". Be
careful in an interview. SMS costs about fifty times what push costs, so an automatic
fallback during a push outage is also an automatic way to spend an unplanned six figures
in an afternoon. The honest answer is that fallback is a product decision per category,
on for two-factor codes and off for everything else, with a spend cap.

<Checkpoint id="fanout-and-limits" label="Chunked fan-out, jittered backoff, per provider breakers, and why automatic SMS fallback is a spending decision" />

---

### Step 10: The final design

```
  calling services
        |
        v
  +--------------+     validate, dedup key, 202
  | Notification |     p99 under 50ms, no provider calls
  |     API      |
  +--------------+
        |
        v
  [ fan-out queue ] <-------------------+
        |                               | chunk messages
        v                               | (1,000 recipients each)
  +--------------+                      |
  | fan-out      |----------------------+
  | workers      |
  +--------------+
        |  reads: preferences cache, device token store
        |
        +----------+----------+----------+
        v          v          v          v
     [push]     [email]     [sms]    [in-app]      <- one queue per channel
     [ x3 ]     [ x3 ]      [ x3 ]                 <- x3 = critical / txn / bulk
        |          |          |          |
        v          v          v          v
     workers    workers    workers     DB write
        |          |          |
        |  each: claim idempotency key (Redis SETNX, 24h)
        |        circuit breaker per provider
        |        retry 5x, exponential, full jitter
        |          |          |
        v          v          v
      APNs/FCM    SES      Twilio
        |          |          |
        +----------+----------+
                   |
                   v
            [ dead letter queue ] --> alerting on depth
                   |
                   v
            delivery status store --> status API
```

The flow in one sentence: **the API accepts and returns, fan-out expands in bounded
chunks, each channel drains at its own provider's pace in its own compartment, and every
send claims a key before it goes out.**

---

### Step 11: What this does not cover

Being explicit about scope is better than being caught out.

- **Delivery receipts.** Push gives you almost nothing. You know APNs accepted the
  message. You do not know the phone received it, and you certainly do not know a human
  read it. Any "read" metric for push is inferred from the app reporting back, which only
  happens if the app is opened.
- **Template rendering and localisation.** Assumed to happen in the fan-out worker from a
  template service. It is a real system with real caching questions and it is not this
  one.
- **Regulatory rules.** Marketing email needs an unsubscribe link and honouring it is a
  legal obligation, not a feature. SMS has per-country rules about sender IDs and consent.
  These shape the product more than the architecture, but failing to mention them when
  the interviewer works at a company that sends marketing email is a missed signal.
- **Cost.** At 25 million SMS a day, at a fraction of a penny each, SMS alone is a
  meaningful line in the budget. The per-user rate limit exists as much for cost control
  as for user experience.
- **Scheduled notifications.** "Send this at 9am in the user's local time" is a scheduler
  problem, not a notification problem, and it is on the
  [distributed job scheduler](8-distributed-job-scheduler) page.

---

### Step 12: The mental model

Four things, and if you remember nothing else from this page, remember these.

**One. The system is a buffer, not a sender.** Almost no part of this design is about
delivering a message, because you do not deliver messages. It is about holding work that
a third party is not ready to accept yet, and deciding what to do with it when they are
still not ready an hour later.

**Two. Isolation costs capacity, and it is worth it.** Four pools of 50 cannot do what one
pool of 200 can. You buy that inefficiency deliberately, because the alternative is that
a slow email provider stops two-factor codes, and that is not a trade anybody makes
knowingly.

**Three. A timeout tells you nothing.** It does not mean failure. Every retry is a
possible duplicate, and the only defence is a key claimed before the call, not after. The
direction you fail in, duplicate or drop, is a product decision you make per category,
and you cannot have neither.

**Four. Any work whose size depends on data will outlive its timeout.** Fan-out to ten
million is not a bigger version of fan-out to ten. Chunk it until each unit of work is
bounded by your code rather than by somebody's follower count.

<Checkpoint id="mental-model" label="The final design and the mental model" />
