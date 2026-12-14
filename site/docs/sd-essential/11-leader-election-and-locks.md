---
id: 11-leader-election-and-locks
title: "Leader Election and Distributed Locks"
description: "Why a lock with a timeout cannot be safe on its own, the fencing token that makes it safe, and why a lease is a guess about a clock rather than a guarantee"

sidebar_position: 11
sidebar_class_name: sidebar-hard
---

<span className="badge badge--danger margin-bottom--md">Hard</span>

> **Interview Question:** "You run twenty copies of a service, and exactly one of them should send the nightly invoice emails. Your colleague suggests a row in Redis: whoever sets it first is the leader, with a thirty second expiry so a crash does not block forever. Tell me what goes wrong, and how you would fix it."

---

### Picture it

A shared office with one printer, and a sign-up sheet on the wall.

The rule is simple. Write your name on the sheet, use the printer, cross your name off. Only one name may be on the sheet at a time.

Somebody writes their name, walks to the printer, and is called into a meeting. Now nobody can print, possibly for hours, because the sheet still has a name on it and the person holding it is gone.

So the office adds a rule: a name expires after thirty minutes. Reasonable, and it solves the stuck case.

Now watch the failure the new rule creates.

Alice writes her name at 2:00. She queues a very large document, and her laptop freezes for thirty five minutes. At 2:30 her name expires. Bob writes his name, and starts printing. At 2:35 Alice's laptop unfreezes. From Alice's point of view nothing has happened at all. She believes she holds the printer, because the last thing she knew was that she did, and she sends her document.

**Two people are printing.** Nobody broke the rules. The expiry did not prevent this, it caused it.

The fix is not a better sheet. The fix is at the printer. Give each name on the sheet a number that only ever increases: Alice is 41, Bob is 42. The printer remembers the highest number it has seen. When Alice's job arrives stamped 41, the printer has already seen 42, and it refuses her job.

That number is a **fencing token**, and it is the answer to the interview question. Everything else on this page is detail around it.

---

### The proper terms

#### A distributed lock cannot be both safe and live

Start with the honest statement, because it reframes everything after it.

A lock holder can stop responding for two reasons you cannot tell apart: it has died, or it is slow. The network cannot distinguish a crashed process from a paused one, and no amount of waiting makes the distinction appear.

So you choose.

**Wait forever** and the lock is safe. Exactly one holder, always. It is also not live: one crash stops the system until a human intervenes.

**Expire the lock** and the system is live. It is not safe, because the original holder may still be running and does not know it was replaced.

Everybody picks the expiry, because availability wins. The important part is that **the expiry does not make it safe, so safety must come from somewhere else.** That somewhere else is the fencing token.

#### Why processes pause for longer than you think

The Alice story sounds contrived. It is not, and listing the real causes is worth doing because it is what convinces people.

A stop-the-world garbage collection pause of several seconds, and occasionally far longer on a large heap. The hypervisor suspending your VM to migrate it. A disk read stalling behind a saturated device. CPU starvation on a noisy host. The process being paused and resumed by the scheduler under memory pressure. A network partition that heals after a minute.

A thirty second lease looks generous. Several of those events routinely exceed it. The question is not whether a holder will ever be paused past its lease, it is how often, and the answer is often enough.

#### Fencing tokens

Every lock acquisition returns a number that strictly increases. The lock service guarantees the increase, which is easy because it is one counter.

The holder then includes that token with every write to the protected resource. **The resource remembers the highest token it has accepted and rejects anything lower.**

A paused holder that wakes up carries a stale token. Its writes are refused. It does not need to know it lost the lock, which matters, because a paused process cannot be told anything.

The requirement this creates is the one that makes it hard in practice: **the protected resource must participate.** A database can do it with a conditional update, `WHERE token < :token`. An object store can do it with a conditional write. A file on a disk and a third-party API that knows nothing about your tokens cannot, and for those a distributed lock is genuinely not safe and you should design so that the operation is idempotent instead.

#### Leases and clocks

A lease is a lock with a time limit, and it rests on an assumption people rarely state: that the holder's clock and the service's clock agree about how long a second is.

A holder calculates its remaining time with its own clock. If that clock drifts, or the VM is suspended and resumed, the holder's idea of its remaining lease is wrong in the dangerous direction.

Two practical defences. Use a **monotonic** clock for elapsed time, never wall clock, because wall clock jumps when NTP corrects it. And have the holder **stop work before it thinks the lease expires**, leaving a safety margin, rather than working up to the final millisecond.

#### Leader election

Leader election is one lock held continuously, with renewal, and the same failure modes.

A sound implementation has four parts. Acquire with an atomic set-if-absent and a TTL. **Renew** on a timer well inside the TTL, typically at a third of it, so a single missed renewal is survivable. **Release on shutdown**, which turns a deployment from a thirty second gap into a one second one. And **step down** when a renewal fails, which means stopping work immediately rather than continuing until the next check.

Stepping down is the part that gets skipped and the part that matters. A leader that notices it cannot renew and keeps working until its next loop iteration is a second leader for however long that takes.

The strong version uses a consensus system, Raft or ZooKeeper's variants, where the leader is elected by a quorum and the algorithm itself guarantees at most one leader per term. The term number is a fencing token by construction, which is not a coincidence: this is the problem consensus was designed to solve, and it is why etcd and ZooKeeper exist.

#### Often you do not need a leader at all

The strongest answer to many leader election questions is to design the need away, and interviewers reward it.

**Partition the work.** Twenty workers and a thousand customers: each worker takes the customers whose hash falls in its range. No leader, and work is spread across twenty machines rather than concentrated in one.

**Make the work idempotent and let several do it.** If sending an invoice is guarded by a conditional update on `invoice_sent_at`, then two processes attempting it produces one email. The database row is doing the mutual exclusion, and it is doing it with a transaction, which is a thing databases are actually good at.

**Use a queue with exactly-once-ish delivery.** One message per invoice, visibility timeouts, and a dedupe key. The queue holds the exclusion.

For the question asked at the top, the honest best answer is the second one. **A lock protecting an operation that could be made idempotent is usually a lock you did not need.** The database guaranteeing one row per invoice is stronger than any lease, because it does not depend on a clock.

---

### In code

Leader election with renewal, step-down, and a fencing token, then the write that checks it.

```python
import time, uuid

class Leader:
    def __init__(self, key, ttl=30):
        self.key = key
        self.ttl = ttl
        self.id = str(uuid.uuid4())
        self.token = None
        self.expires = 0

    def acquire(self):
        # Set if absent, plus a counter bump, in one atomic
        # step. The counter is the fencing token and it only
        # ever goes up.
        token = redis.eval(ACQUIRE_LUA, [self.key],
                           [self.id, self.ttl])
        if token:
            self.token = int(token)
            # Monotonic, never wall clock: NTP can move
            # wall clock backwards and the lease with it.
            self.expires = time.monotonic() + self.ttl
        return token is not None

    def renew(self):
        # Only the current holder may renew, so the Lua
        # script compares self.id before extending.
        ok = redis.eval(RENEW_LUA, [self.key],
                        [self.id, self.ttl])
        if ok:
            self.expires = time.monotonic() + self.ttl
        return bool(ok)

    def safe_to_work(self):
        # Stop a few seconds BEFORE the lease ends. Working
        # to the last millisecond assumes this process will
        # not be paused, which is the assumption that fails.
        return time.monotonic() < self.expires - 5


def run_leader_loop(work):
    lock = Leader("invoices:leader")
    try:
        while True:
            if not lock.acquire():
                time.sleep(1)
                continue
            # Renew at a third of the TTL, so one missed
            # renewal is not immediately fatal.
            while lock.renew():
                if not lock.safe_to_work():
                    break          # step down, do not push on
                work(token=lock.token)
                time.sleep(lock.ttl / 3)
    finally:
        # Release on shutdown turns a 30 second gap after a
        # deploy into a 1 second one.
        lock.release()


def send_invoice(customer_id, token):
    # The resource enforces it. A woken-up old leader
    # arrives with a smaller token and is refused here,
    # without ever being told it is no longer leader.
    rows = db.execute("""
        UPDATE customers
           SET invoice_sent_at = now(), fence = %s
         WHERE id = %s
           AND fence < %s
           AND invoice_sent_at IS NULL
    """, [token, customer_id, token])

    if rows == 0:
        return          # someone newer did it, or we lost
    mail.send(customer_id)
```

The last function is the whole lesson. The lock makes a second sender **unlikely**. The `fence < %s` and `invoice_sent_at IS NULL` conditions make a second email **impossible**, and they would do so even with no lock at all.

---

### What they ask next

**"Is Redlock safe?"**
It is contested, and the useful answer is to explain the disagreement rather than take a side. Redlock acquires a lock on a majority of independent Redis nodes. The criticism is that it still depends on bounded clock drift and bounded pauses for its safety argument, so it does not remove the need for fencing. The practical position: Redlock is fine for efficiency, meaning you would prefer not to do the work twice, and insufficient for correctness, meaning doing it twice is unacceptable. For correctness, fence it or make it idempotent.

**"Why not just use ZooKeeper or etcd?"**
You should, when you need real leader election. They implement consensus properly, give you a monotonic term number without any extra work, and handle the partition cases you would otherwise get wrong. The cost is another stateful system to operate, and for many problems the right answer is a database transaction rather than either option.

**"What happens during a network partition?"**
With a majority-based system, the side with a quorum keeps a leader and the minority cannot elect one, so you lose availability on the minority side and keep safety everywhere. With a single Redis you can get a leader on each side, which is precisely why fencing matters: the stale leader's writes are refused by the resource even though it still believes it leads.

**"How long should the lease be?"**
Long enough to survive your worst realistic pause, which means looking at your GC pause distribution rather than guessing. Short enough that a crash does not stop the work for too long. Ten to thirty seconds is typical, renewed at a third of that, and the number should be justified rather than picked.

**"What if the leader is slow rather than dead?"**
This is the case the whole page is about, and it is the one the answer must address directly: the lock service cannot tell, so it will expire the lease and elect a new leader while the old one is still running. Only the fencing token or an idempotent operation prevents damage.

**The common wrong answer** is `SETNX` with a TTL, described as if the TTL makes it safe. The TTL is what makes two leaders possible. Say that sentence and the rest of the conversation goes well.

---

### Say this in the interview

*"The Redis row with an expiry gives liveness, not safety, and it is worth being precise about why. The lock service cannot distinguish a crashed holder from a paused one, because the network looks identical in both cases. So either it waits forever, which is safe and not live, or it expires the lease, which is live and not safe. Choosing the expiry is right, but it means the expiry is the thing that creates two leaders rather than preventing them.*

*The concrete failure: leader A acquires with a thirty second lease, then has a forty second stop-the-world GC pause, or its VM is suspended for a migration. The lease expires, B becomes leader and starts sending invoices. A wakes up, and from A's point of view no time has passed and it is still the leader, so it sends them too. Customers get two emails.*

*The fix is not a longer lease, because any value I pick can be exceeded. It is a fencing token. Each acquisition returns a strictly increasing number, the leader attaches it to every write, and the protected resource remembers the highest token it has seen and rejects anything older. A woken up stale leader is refused without needing to be told anything, which matters, because you cannot notify a paused process.*

*I would also renew at a third of the TTL so one missed renewal is survivable, release on shutdown so a deploy costs a second instead of thirty, use a monotonic clock since wall clock jumps when NTP corrects it, and stop working a few seconds before the lease ends rather than running to the last millisecond.*

*But for this specific problem I would argue the lock is the wrong tool. Invoicing can be made idempotent: a conditional update that sets invoice_sent_at only where it is null, with the fence check alongside. Then two leaders produce one email, enforced by a database transaction rather than by a lease that depends on clocks. The lock becomes an efficiency measure rather than a correctness one, and I would rather have correctness in the database. If I genuinely needed strong leader election, I would use etcd or ZooKeeper, where the term number is a fencing token by construction, instead of building it on Redis."*
