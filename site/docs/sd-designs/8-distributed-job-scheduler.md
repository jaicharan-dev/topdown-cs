---
id: 8-distributed-job-scheduler
title: "Design a Distributed Job Scheduler"
description: "A system design interview worked one decision at a time: why one scheduler is a single point of failure and two is worse, why a lock held across a pause is not a lock, and why exactly once execution is not available at any price."

sidebar_position: 8
sidebar_class_name: sidebar-hard
---

<span className="badge badge--danger margin-bottom--md">Hard</span>

---

### How to read this page

The design at the bottom is not the answer. The answer is the order the decisions were
made in, and what each one cost.

> **If you are revising the night before**, read Steps 2, 4, 6 and 8, then the final
> design in Step 11. That is the spine: notice that scheduling and running are two
> systems, notice that a lock does not stop a paused process from acting, notice that
> fencing tokens are the only real fix, and notice that exactly once is not on the menu.

This is the question that is really about **distributed correctness wearing a cron job's
clothes**. The scheduling is easy. Making sure a job runs when a machine freezes, and
does not run twice when it thaws, is the hard part, and it is the part that is the same
in every distributed system you will ever build.

Three things it leans on rather than repeating:
[leader election and distributed locks](../sd-essential/11-leader-election-and-locks),
[queues and async work](../sd-essential/4-queues-and-async), and
[timeouts, retries and backoff](../sd-essential/6-timeouts-retries-backoff).

---

### Picture it

A night watchman with a ring of keys and a list of doors to lock at set times.

One watchman is simple and completely reliable until the night he is ill, when nothing
gets locked and nobody finds out until morning.

So you hire a second watchman, and now you have a real problem. If both work every night,
every door gets locked twice, which is mostly harmless for doors and very much not
harmless if the task is "charge the customer's card". If only one works, they have to
agree which, every night, without being able to see each other.

So they agree on a rule: whoever holds the brass key is on duty. The key hangs in the
hall, and the first one to take it works that night.

Then this happens. The first watchman takes the key, starts his round, and halfway
through he has a small stroke and stands motionless in a corridor for ninety seconds. He
is not dead. He simply is not moving, and nobody can tell the difference.

The second watchman, finding him unresponsive, takes the key and begins the round. A
minute later the first watchman recovers, has no idea any time passed, **believes he is
still holding the key**, and continues locking doors behind the second watchman.

**A lock does not stop a paused process. It only stops a process that is checking.** That
is the whole question, and the rest of this page is about the one mechanism that actually
fixes it.

---

### Step 1: Pin down what we are building

"Job scheduler" covers several things. Worth separating them in the first minute.

- **Cron-style recurring jobs.** "Every day at 02:00, run the billing rollup."
- **One-shot scheduled jobs.** "Send this reminder at 09:00 on the 14th."
- **Delayed jobs.** "Retry this in 30 seconds." Very high volume, very short horizon.
- **Workflows.** "Run A, then B and C in parallel, then D." A different system; say so.

What a user of the system can set: a schedule, a target (an HTTP endpoint or a queue
name), a payload, a timeout, and a retry policy.

What the system promises, and this is the sentence the whole design has to earn:

> **Every due job is handed to a worker at least once, within a bounded delay of its due
> time, and the system tells you truthfully which jobs ran and which did not.**

Notice what is not promised. Not "exactly once". We will get to why in Step 7, and the
short version is that it is not available, from anyone, at any price.

---

### Step 2: The numbers, before the boxes

- **10 million** scheduled job definitions.
- Due rate averages **2,000 a second**, so around 120,000 a minute.
- The distribution is savagely uneven. Humans write schedules at round numbers, so
  **midnight is perhaps 30x the average minute**, and the first second of midnight is
  worse than the rest of that minute put together.
- Job durations span **100ms to an hour**, which is four orders of magnitude and is a
  problem all by itself.
- A job definition is maybe 1 KB with its payload, so 10 GB of definitions. Small.

Two numbers decide the architecture.

**The first is the spike.** If 60,000 jobs are due at 00:00:00, the scheduler has one
second to dispatch them, and every downstream system gets a wall of traffic at the same
instant. A scheduler that handles the average and not the spike is a scheduler that fails
once a day, at midnight, which is the worst possible time for a human to be looking.

**The second is the duration range.** A 100ms job and a one hour job cannot share a
worker pool, cannot share a timeout, and cannot share a lease duration. Any design that
treats them as the same thing will either kill long jobs early or take an hour to notice
a dead worker.

:::decision
**Scheduling and execution are two separate systems, connected by a queue.**

The scheduler's only responsibility is to notice that a job is due and put a message on a
queue. It never runs anything. It never makes an HTTP call to a customer endpoint. Its
whole job is "what time is it, and what is due".

Workers pull from the queue and do the work.

*Cost:* an extra hop, and a queue to operate. In exchange, the scheduler becomes a small
component with one job, which is the only way it will survive the midnight spike, and
workers scale independently of scheduling.
:::

This separation is the single most useful thing to say early. It converts "design a
scheduler" into "design a small thing that is right about time" plus "design a worker
pool", and the second of those is a solved problem.

<Checkpoint id="scope-and-numbers" label="At-least-once with bounded delay, the midnight spike, and why scheduling and execution must be separate" />

---

### Step 3: The obvious design, and how far it gets

```
every second:
  SELECT * FROM jobs WHERE next_run_at <= NOW() AND state = 'pending'
  for each: push to queue, set next_run_at = next occurrence
```

One process, a loop, an indexed query. It is a good design and it works.

The index on `next_run_at` makes the query cheap: the due jobs are contiguous at the
start of the index, so the database reads exactly the rows it returns. At 2,000 due a
second this is a small query running once a second.

It holds up fine. Right until the process dies.

Then nothing is scheduled. Not "slowly", not "degraded": nothing, silently, until a human
notices. And the thing people get wrong when they first fix this is that **the obvious fix
makes it worse**.

---

### Step 4, Break #1: the second scheduler

:::broke
To remove the single point of failure, run two schedulers.

Both wake at 02:00:00. Both run `SELECT * FROM jobs WHERE next_run_at <= NOW()`. Both get
the same 4,000 rows. Both push them to the queue.

Every job runs twice. The billing rollup runs twice. Customers are charged twice.

You add a `state` column and have each scheduler claim rows by setting `state = 'claimed'`
before dispatching. Both schedulers read the rows before either writes, both see
`pending`, and both claim. Nothing changed, because a read followed by a write is not
atomic unless you make it so.
:::

Two schedulers is strictly worse than one: one fails by doing nothing, which is visible
and recoverable, while two fail by doing everything twice, which is invisible until a
customer complains.

There are two real fixes and they suit different scales.

:::decision
**Option A: one active scheduler, elected, with the others as hot standbys.**

The schedulers compete for a lease in a store that can do atomic compare-and-set: etcd,
ZooKeeper, Consul, or a single row in the database. The holder renews every few seconds.
If it stops renewing, the lease expires and another takes it.

Simple, easy to reason about, and the standby takes over in seconds.

*Cost:* one process does all dispatching, so it has to handle the midnight spike alone.
At 60,000 jobs in one second that is probably fine, since dispatching is just a queue
write, but it is a ceiling you have to measure rather than assume. And there is a
failover gap: between the old leader dying and the lease expiring, nothing is dispatched.
With a 10 second lease, jobs due in that window are up to 10 seconds late.
:::

:::decision
**Option B: partition the job space, and let every scheduler work.**

Hash each job ID into one of 256 partitions. Each scheduler owns a subset of partitions
and queries only those:

```sql
SELECT * FROM jobs
WHERE next_run_at <= NOW() AND partition IN (0, 1, 2, ...)
```

No two schedulers see the same job, so no coordination is needed in the hot path. All of
them work, so the spike is spread. Partition assignment is a much smaller consensus
problem than per-job coordination, and it changes only when the fleet changes.

*Cost:* rebalancing. When a scheduler dies, its partitions must be reassigned, and during
the handover a partition can briefly have two owners or none. You have not removed the
coordination problem, you have made it rarer and coarser, which is usually the right
move but is not the same as solving it.
:::

Option B is what you say for a large system, and the reason is worth stating directly:
**coordinate over the assignment, not over every job.** Coordination that happens once
per fleet change is cheap. Coordination that happens 2,000 times a second is the system.

---

### Step 5: Finding due jobs without scanning

The indexed query is fine at 10 million jobs. It stops being fine when the table is a
billion rows with high write churn, because every dispatch updates `next_run_at`, which
means updating the index, which means the index is a write hotspot at exactly the point
in the index where the reads are.

Two structures are worth knowing.

**Time buckets.** Round every due time down to the minute and store jobs keyed by bucket:

```
jobs:due:2026-12-14T02:00  ->  { job ids }
jobs:due:2026-12-14T02:01  ->  { job ids }
```

Finding due work becomes reading one key rather than a range query. Scheduling becomes
appending to a key. There is no range scan and no shared index hotspot, because each
minute is a different key.

**The hierarchical timing wheel**, which is what an operating system kernel uses. An
array of slots for the next 60 seconds, another for the next 60 minutes, another for the
next 24 hours. A job goes in the coarsest wheel that fits, and when an hour slot fires,
its contents are redistributed into the minute wheel. Insertion is O(1), and so is
advancing the clock.

In an interview, **buckets are the answer and the wheel is the thing you mention**.
Buckets are durable, they survive a restart, and they shard naturally by time. A timing
wheel is in-memory and has to be rebuilt from durable storage on startup, which makes it
an optimisation inside one node rather than the system's design.

A detail that separates people who have built this from people who have read about it:
**read the bucket slightly early**, a second or two before it is due, so dispatch latency
does not include the read. The scheduler is then working a tiny bit ahead of real time,
which is the correct way to hit a deadline.

<Checkpoint id="time-buckets" label="Per minute buckets instead of a shared index hotspot, and why the timing wheel is an in-node optimisation" />

---

### Step 6, Break #2: the lease that outlived the pause

:::broke
Scheduler A holds the lease with 10 seconds left on it. It reads the 02:00 bucket and is
about to dispatch 4,000 jobs.

The JVM begins a stop-the-world garbage collection. Or the hypervisor migrates the VM.
Or the machine swaps. A takes 25 seconds to execute its next instruction, and from the
inside, no time passes at all.

The lease expires at 10 seconds. Scheduler B acquires it, reads the 02:00 bucket, and
dispatches all 4,000 jobs.

At 25 seconds, A resumes. Its next line of code dispatches 4,000 jobs. It does not check
the lease first, because it checked 25 seconds ago and from its point of view that was
immediately before this instruction.

Everything runs twice. **Both schedulers behaved correctly.** The lock worked exactly as
designed. The problem is that a lock is a statement about the past, and A acted on a
statement that had expired while it was not running.
:::

This is the most important failure in distributed systems and it is worth being able to
state it crisply: **you cannot build a correct system on the assumption that a process
which held a lock a moment ago still holds it**, because a process cannot measure how long
it has been paused.

Checking the lease immediately before acting does not fix it. The pause can land between
the check and the action. There is no ordering of local operations that closes the
window, because the window is not in your program, it is in the gap between your program
and the clock.

:::decision
**Fencing tokens. The lock hands out a number that only ever increases, and the resource
rejects anything stamped with an old one.**

Every lease acquisition returns a monotonically increasing token: A holds token 33, and
when B takes over it holds token 34.

Every write carries its token. The receiving system records the highest token it has seen
and rejects anything lower:

```
dispatch(job, token=33)  -> queue has seen 34, rejects
dispatch(job, token=34)  -> accepted
```

Now when A wakes up and dispatches with token 33, the dispatch is refused. A does not
need to know it was paused. It does not need a working clock. **The correctness is
enforced at the resource, by a number, not at the client, by a belief.**

*Cost:* the resource has to support it, and many do not. A plain HTTP endpoint will not
check your fencing token. So you either put the check in something you control, which
usually means the queue write goes through a component that tracks the token, or you
accept at-least-once and make the jobs idempotent instead.
:::

That last clause is where almost every real system lands, so it is worth saying plainly:
**fencing is the correct fix, and idempotent jobs are the practical one.** Most teams
build the second and should be able to explain the first.

<Checkpoint id="fencing" label="Why a lease cannot survive a pause, and why fencing tokens move correctness to the resource" />

---

### Step 7: Exactly once, and why you are not getting it

The interviewer will ask whether you can guarantee a job runs exactly once. The answer is
no, and being able to say why is the point of the question.

A worker takes a job, runs it, and must record that it finished. Those are two operations
against two different systems, and the worker can die between them.

- **Record first, then run.** If it dies in between, the job is marked done and never
  ran. That is **at most once**.
- **Run first, then record.** If it dies in between, the job ran and is still marked
  pending, so it runs again. That is **at least once**.

There is no third ordering. The only way to make them one operation is for the work and
the record to be in the same transactional system, which is true if the job's only effect
is a database write in your database, and false the moment it sends an email, charges a
card, or calls an API.

:::decision
**At-least-once delivery, with idempotency moved into the job itself.**

Each dispatch carries a unique execution ID, deterministic from the job and its scheduled
time: `job-8812:2026-12-14T02:00:00Z`. A retry of that occurrence carries the same ID. The
next occurrence carries a different one.

The job is responsible for making the ID mean something: insert it into a `processed`
table inside the same transaction as its work, and the second attempt's insert fails and
the job does nothing.

*Cost:* you have pushed correctness onto every job author, and they will get it wrong.
The mitigation is to make the deduplication a library rather than a convention, and to
accept that non-transactional side effects, the email and the card charge, can still
happen twice. For those, the duplicate has to be made harmless at the provider, with the
same idempotency key you passed down.
:::

**"Effectively once" is at-least-once plus idempotent work**, and if anybody sells you
exactly-once delivery across a network, they are describing at-least-once delivery with
deduplication somewhere you have not looked at yet.

---

### Step 8, Break #3: everything is due at midnight

:::broke
It is 00:00:00. Sixty thousand jobs are due in the same second, because humans write
`0 0 * * *` and almost nobody writes `0 0 * * *` with an offset.

The scheduler dispatches 60,000 messages in a second, which it can do. Then 60,000 jobs
hit the worker pool at once, and every one of them calls the same internal API, which
sees its entire daily peak in a two second window and falls over.

Meanwhile the real 00:00 jobs, the ones that matter, are queued behind 40,000 low
priority report generations that happened to be written with the same schedule.

And the next minute's bucket is now late, because the workers are still busy.
:::

Three fixes, and a good answer uses all three.

**Jitter the schedule.** When a job is created with a schedule like `0 * * * *`, assign it
a deterministic offset derived from its ID, spreading it across the first 60 seconds of
the hour. Deterministic so the job runs at a consistent time each day rather than
hopping, derived from the ID so it needs no extra storage. Jobs that genuinely must run at
exactly 00:00:00 opt out explicitly, and there will be far fewer of them than claim to
need it.

**Rate limit the dispatcher.** The scheduler does not need to empty the bucket in one
second. Give it a maximum dispatch rate, say 5,000 a second, and let the midnight bucket
drain over twelve seconds. Jobs are twelve seconds late, which no daily rollup cares
about, and the downstream systems see a slope instead of a wall.

**Priority queues on the worker side.** The same three-class split that works everywhere:
critical, normal, bulk. A report generation does not get to delay a payment retry just
because they share a cron expression.

**Catch-up policy** belongs here too, because it is the question an interviewer asks next.
If the scheduler was down from 02:00 to 04:00, what happens to the hourly job that missed
two runs? There is no universal answer, so it is a per-job setting:

- `skip`: only run the latest occurrence. Correct for "send the current dashboard".
- `catch_up`: run every missed occurrence in order. Correct for "process each hour's
  batch", and dangerous, because a long outage releases a flood.
- `catch_up_bounded`: run missed occurrences, up to N. The usual right answer.

Defaulting to `skip` and letting people opt into catch-up is safer than the reverse,
because the failure mode of `skip` is a missing run that somebody notices, and the failure
mode of `catch_up` is a thousand simultaneous runs at the moment you are recovering from
an outage.

<Checkpoint id="the-spike" label="Deterministic jitter, a rate limited dispatcher, and why catch-up defaults to skip" />

---

### Step 9: Long jobs, dead workers, and clocks

**Leases on execution, not just on scheduling.** A worker that takes a job holds a lease
on it and renews while it runs. If the worker dies, the lease expires and the job becomes
visible again. This is the same mechanism as the scheduler lease and it has the same
flaw, so the same answer applies: the job must be idempotent, because a worker that
pauses for longer than its lease will have its work redone underneath it.

**Lease duration is per job, not global.** This is where the four orders of magnitude in
Step 2 come back. A 30 second lease on an hour-long job means it is redispatched 120
times. A one hour lease on a 100ms job means a dead worker goes unnoticed for an hour.
The lease is derived from the job's declared timeout, and renewed on a heartbeat at a
fraction of it.

**Jobs that exceed their timeout get killed**, and this needs saying because a job that
hangs forever while renewing its lease is invisible: it is not failing, it is not
finishing, and no alarm fires. A hard upper bound on wall clock time, enforced by the
worker and by the scheduler independently, is the only thing that catches it.

**Clock skew.** Scheduler nodes do not agree on the time. With NTP, drift between
machines is milliseconds to tens of milliseconds, and for jobs scheduled to the minute
that does not matter. It matters in two places:

- **Lease expiry.** If A thinks the lease expires at T and B thinks T minus 5 seconds, B
  may take the lease while A believes it holds it. This is why lease stores use their own
  clock rather than the clients', and why fencing tokens are the actual defence instead
  of tighter clock sync.
- **Ordering.** Never order events by wall clock timestamps from different machines. Use
  the sequence numbers the store gives you.

A sentence worth having ready: **NTP sync is an optimisation, not a correctness mechanism.
Any design whose correctness depends on two machines agreeing about the time is broken,
and the amount of skew only decides how often.**

---

### Step 10: The final design

```
  API: create / update / delete job
        |
        v
  +---------------------+
  | job definitions     |  10M rows, partition = hash(job_id) % 256
  | schedule, target,   |
  | payload, timeout,   |
  | retry, catch_up     |
  +---------------------+
        |
        v
  [ time buckets, one key per minute ]
    jobs:due:2026-12-14T02:00 -> { job ids }
        ^
        |  written on create, and on each dispatch for the next occurrence
        |
  +--------------------------------------------+
  | scheduler fleet (N nodes)                  |
  |  - owns a subset of the 256 partitions     |
  |  - partition assignment via lease store    |
  |  - reads its buckets ~2s early             |
  |  - dispatches at a capped rate             |
  |  - stamps every dispatch with a fencing    |
  |    token from the lease store              |
  +--------------------------------------------+
        |
        v
  [ dispatch queue: critical | normal | bulk ]
        |   message = job + execution_id + fencing token
        |   execution_id = job-8812:2026-12-14T02:00:00Z
        v
  +--------------------------------------------+
  | worker pool                                |
  |  - lease per job, from the job's timeout   |
  |  - heartbeat renew while running           |
  |  - hard kill at the wall clock bound       |
  |  - dedup on execution_id in the job's own  |
  |    transaction                             |
  +--------------------------------------------+
        |
        +--> retry with backoff + jitter --> dead letter queue --> alerts
        |
        v
  +---------------------+
  | execution history   |  what ran, when, outcome, duration
  +---------------------+     the truthful answer the promise required
```

In one sentence: **partitioned schedulers read per-minute buckets slightly early, dispatch
at a capped rate with a fencing token and a deterministic execution ID, and workers hold
per-job leases and deduplicate on that ID inside their own transaction.**

---

### Step 11: What this does not cover

- **Workflows and dependencies.** "Run B after A succeeds" is a DAG executor, which needs
  state per run and a different data model. Airflow and Temporal exist for this and
  saying so is better than designing a worse one in forty minutes.
- **Scheduling by user local time.** "09:00 in the user's time zone" means a job's due
  time depends on a time zone database that changes a few times a year, sometimes with
  weeks of notice. The due time has to be recomputed when the rules change, which is a
  real and unglamorous piece of work.
- **Backfills.** Running a year of a daily job on demand is a different access pattern
  that will flood the normal queues if it goes through them. It needs its own lane.
- **Multi-region.** One region owns scheduling for a job, because two regions both
  deciding a job is due is Step 4 again with worse latency between the participants.
- **Fairness.** One tenant scheduling a million jobs will starve everyone else unless
  dispatch is fair-queued per tenant.

---

### Step 12: The mental model

**One. Scheduling and execution are different systems.** The scheduler answers "what is
due", writes to a queue, and does nothing else. Every design that has the scheduler doing
work is a design where a slow job delays an unrelated one.

**Two. A lock is a statement about the past.** A process cannot tell how long it was
paused, so it cannot know its lease is still valid, no matter how recently it checked.
Fencing tokens are the only real fix, because they move the check to the resource, where
it is a comparison of two numbers rather than a belief about elapsed time.

**Three. Exactly once does not exist across a network.** Choose at-least-once and make the
work idempotent, with a deterministic execution ID that a retry reuses and the next
occurrence does not. Anything else is at-least-once with the deduplication hidden
somewhere you have not read.

**Four. Humans schedule at round numbers.** The load is not uniform and never will be.
Jitter on write, cap the dispatch rate on read, and default catch-up to skip, because the
dangerous moment is the one just after an outage when the system is least able to absorb
a flood.

<Checkpoint id="mental-model" label="The final design and the mental model" />
