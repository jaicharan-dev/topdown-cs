---
id: 6-timeouts-retries-backoff
title: "Timeouts, Retries and Backoff"
description: "Why a slow dependency takes down a healthy service, how three retries become twenty seven requests, and the jitter that stops a recovering system being knocked over again"

sidebar_position: 6
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>

> **Interview Question:** "Your checkout service calls a payment provider that normally answers in 50ms. One afternoon it starts taking 30 seconds instead. Checkout goes down completely within two minutes, including the pages that never touch payments. Explain why, then tell me what you should have built."

---

### Picture it

A help desk with twenty clerks.

A customer arrives with a question the clerk cannot answer alone, so the clerk phones a specialist upstairs and waits. Normally the specialist answers immediately and the clerk is free again in a moment.

This afternoon the specialist is not picking up. The clerk waits, because nobody told him when to stop waiting.

The second customer arrives and the second clerk phones upstairs. Then the third. Within a few minutes all twenty clerks are holding telephones, listening to a ringing tone, and the queue in the lobby stretches to the door. Everybody in that queue is now waiting, including the eleven people who only wanted a form stamped and never needed the specialist at all.

Nothing is broken downstairs. Every clerk is healthy. The desk is down because twenty clerks are standing still, and they are standing still because none of them was given permission to hang up.

**A timeout is permission to hang up.** Almost everything else on this page is about what to do in the moment after you hang up.

---

### The proper terms

#### The failure is yours, not theirs

The slow dependency did not take your service down. Your service took itself down by letting a slow dependency consume a resource it shares with everything else.

That resource has a name. It is your connection pool, your thread pool, your worker count, whatever bounds how many requests you can have in flight. Little's Law gives the shape of it:

$$L = \lambda W$$

Requests in flight equals arrival rate times time in system. At 200 requests a second and a 50ms dependency, you need $200 \times 0.05 = 10$ workers in flight. Let $W$ become 30 seconds and the same arrival rate needs $200 \times 30 = 6{,}000$. You have 20. The other 5,980 are queued in front of them, and every request that needed nothing from the payment provider is queued behind the ones that did.

This is why the outage is total rather than partial, and it is the sentence interviewers are listening for: **slow is worse than down**. A dependency that fails instantly frees your worker instantly. A dependency that hangs holds it.

#### Two timeouts, not one

A connect timeout bounds how long you wait to establish a connection. It should be short, under a second, because a healthy host either accepts quickly or is not there.

A read timeout, sometimes called a request timeout, bounds how long you wait for the answer after the request is sent. This is the one that matters, and the one most often left at a library default, which for a lot of HTTP clients is **no timeout at all**.

How do you choose the number? Not by guessing, and not by taking the average. Take the dependency's p99.9 latency and add a margin. If p99.9 is 400ms, a 1 second timeout cuts off a vanishingly small number of good requests and bounds the damage from bad ones at 1 second. A 30 second timeout on a 50ms service is not caution, it is an unbounded wait written down.

#### Retries multiply, and the multiplication compounds

A retry is the obvious response to a timeout, and on its own it is correct: most failures are transient, and the second attempt usually works.

The danger is what happens when the failure is not transient.

Service A calls B, which calls C. Each retries three times. C is struggling. B's one call to C becomes 3. A's one call to B becomes 3 calls, each of which becomes 3 calls to C. C now receives **9 requests** for every 1 the user made. Add one more layer and it is 27.

So at precisely the moment a dependency is overloaded, the system in front of it multiplies its load by an order of magnitude. The retries are not helping it recover. They are the reason it cannot.

Two rules follow, and both are worth stating in an interview.

**Retry at one level, not every level.** Usually the level closest to the user, or the one with the best information about whether the operation is safe to repeat.

**Cap retries by budget, not by count.** A retry budget allows retries to be at most some small percentage of total traffic, say 10%. When everything is healthy, the few failures all get retried. When half of all requests are failing, the budget is exhausted immediately and the rest fail fast. The behaviour you want is exactly this: retries help with isolated failures and switch themselves off during a systemic one.

#### Backoff, and why jitter is not a detail

Retrying immediately is retrying into the same overload. So each attempt waits longer than the last:

$$\text{delay} = \text{base} \times 2^{\text{attempt}}$$

That is exponential backoff, and it is only half of the answer.

Picture a thousand clients that all failed at the same moment, because the dependency restarted. All thousand wait exactly one second. All thousand retry at the same instant. The dependency, which is one second into its recovery, is hit by a thousand simultaneous requests and falls over again. All thousand wait two seconds. It happens again, at two seconds, then four.

Backoff without jitter does not spread load. It synchronises it, and the synchronisation survives every doubling.

**Jitter** is randomness added to the delay so that clients which failed together do not return together. Full jitter picks uniformly between zero and the computed delay:

$$\text{delay} = \text{random}(0,\ \text{base} \times 2^{\text{attempt}})$$

It looks crude and it works extremely well. If you remember one thing from this page beyond the timeout itself, it is that the random number is load bearing.

#### Retry only what is safe to retry

A timeout does not tell you the request failed. It tells you that **you do not know**. The payment may have been taken and the response lost on the way back.

So before retrying, ask whether repeating the operation can do harm. A read is always safe. A write is safe only if it is idempotent, which usually means the caller sends an idempotency key and the server records it. That machinery is covered in the API lane, under idempotency keys, and the connection to make here is simple: **retries and idempotency are one design, not two.** A system that retries writes without idempotency keys is a system that will eventually charge somebody twice.

#### Deadlines, which beat timeouts

A per-call timeout is local. If A gives B 5 seconds, and B gives C 5 seconds, and C gives D 5 seconds, then A can be waiting 15 seconds for a call it intended to bound at 5.

A **deadline** is an absolute point in time, set once at the edge and passed down with every call. Each service computes its remaining budget as `deadline - now`, and uses that as its timeout. When the budget is gone, a service does not even make the call. It fails immediately, because it already knows the answer would arrive too late to be used.

This also stops a specific waste: work that continues after nobody is waiting for it. Without deadline propagation, a user who gave up ten seconds ago can still be causing database load.

---

### In code

Retry with full jitter, a budget, and a deadline that travels.

```python
import random, time

class Budget:
    """Caps retries at a share of total traffic, so a
    systemic failure cannot multiply into a stampede."""
    def __init__(self, ratio=0.1, per=60):
        self.ratio, self.per = ratio, per
        self.calls, self.retries = 0, 0

    def allow(self):
        return self.retries < self.calls * self.ratio


def call_with_retries(fn, deadline, budget,
                      base=0.05, attempts=3):
    budget.calls += 1
    last = None

    for attempt in range(attempts):
        remaining = deadline - time.time()
        # Already out of time: do not start a call whose
        # answer arrives after anyone cares.
        if remaining <= 0:
            raise TimeoutError("deadline exceeded")

        try:
            # The call never gets longer than what is left
            # of the caller's budget.
            return fn(timeout=remaining)
        except Retryable as e:
            last = e

        if attempt == attempts - 1:
            break
        if not budget.allow():
            break          # systemic failure: stop trying
        budget.retries += 1

        # Full jitter. Uniform between zero and the backoff,
        # so a thousand clients that failed together do not
        # come back together.
        delay = random.uniform(0, base * (2 ** attempt))
        # Never sleep past the deadline.
        if time.time() + delay > deadline:
            break
        time.sleep(delay)

    raise last
```

Three things in that code are the answer to the interview question. The call's timeout is **derived from the deadline**, so nested calls cannot sum past the caller's limit. The budget breaks the loop during a systemic failure rather than during an isolated one. And the sleep is uniform-random rather than fixed.

---

### What they ask next

**"How many retries?"**
Two or three, and the number matters far less than the budget and the jitter. Most transient failures clear on the first retry. If three have failed, a fourth is unlikely to succeed and is likely to be part of the problem.

**"Which errors do you retry?"**
Timeouts, connection failures, 429 and 503, which are the server telling you to come back. Never 400 or 404 or 422, because a malformed request stays malformed. If the response carries `Retry-After`, obey it rather than your own backoff: the server knows more than you do about when it will be ready.

**"What timeout should the user-facing request have?"**
Shorter than you think, and it should be the budget everything else is spent out of. If the page must render in 2 seconds, set the deadline at 2 seconds and let each dependency take what remains. The alternative, where each dependency gets its own generous timeout, means the user's experience is the sum of everyone's worst case.

**"How is this different from a circuit breaker?"**
Retries handle a request that failed. A circuit breaker handles a dependency that is failing, by stopping calls entirely for a while. They sit together: the breaker decides whether to call at all, the retry decides what to do when a permitted call fails. A system with retries and no breaker keeps hammering a dead dependency with well-spaced, well-jittered, completely useless requests.

**The common wrong answer** is "add retries with exponential backoff" and stopping there. Without jitter it synchronises clients. Without a budget it multiplies load exactly when load is the problem. Without idempotency it duplicates writes. Without a deadline it lets nested timeouts add up.

---

### Say this in the interview

*"The thing that took checkout down is not the payment provider, it is that we let a slow call hold a shared resource. Every request waiting on that provider is holding a worker from a fixed pool. By Little's Law, if the dependency goes from 50 milliseconds to 30 seconds, the number of workers I need goes up by the same factor of six hundred, so the pool is exhausted in seconds and requests that never touch payments queue behind the ones that do. The general version is that slow is worse than down, because a fast failure returns the worker and a hang keeps it.*

*So the first fix is a read timeout set from the dependency's p99.9 plus a margin, not a library default, and certainly not thirty seconds. A connect timeout separately, and short.*

*Then retries, carefully. The naive version is dangerous: if every layer retries three times, a three layer call chain multiplies load on the struggling service by twenty seven, exactly when it is least able to take it. So I retry at one layer, I cap retries as a percentage of traffic with a retry budget so they switch themselves off during a systemic failure, and I back off exponentially with full jitter. The jitter is not cosmetic. Without it, a thousand clients that failed together wait the same second and return in the same instant, and they knock over the service they were waiting for, repeatedly, at every doubling.*

*I would only retry what is safe to retry. A timeout means I do not know whether the write happened, so retrying a payment without an idempotency key is how you charge someone twice. Retries and idempotency keys are one design.*

*The last piece is deadlines rather than per-call timeouts. I set an absolute deadline at the edge and pass it down, and each service uses the remaining time as its timeout. Otherwise three nested five second timeouts give the user a fifteen second wait, and work keeps running for a user who left.*

*And this pairs with a circuit breaker. Retries deal with a failed request, a breaker deals with a failing dependency, and without the breaker I am just sending very politely spaced requests to something that is dead."*
