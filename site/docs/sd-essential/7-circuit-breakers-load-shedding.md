---
id: 7-circuit-breakers-load-shedding
title: "Circuit Breakers and Load Shedding"
description: "Why an unbounded queue is a way of failing slowly instead of quickly, the three breaker states and the half open probe, and why rejecting ten percent of traffic is how you serve the other ninety"

sidebar_position: 7
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>

> **Interview Question:** "A service of yours is receiving more traffic than it can handle. It does not crash. It just gets slower and slower until every request times out and the whole thing is useless. Why did adding a queue make this worse rather than better, and what would you do instead?"

---

### Picture it

A restaurant with one chef and forty tables.

On a normal evening, orders arrive at about the rate the chef can cook, and food reaches tables in fifteen minutes. Tonight a coach party arrives and orders are coming in three times faster than the chef can work.

The waiters do what waiters do. They take every order and pin the tickets to the rail.

The rail fills. An order taken at eight o'clock is cooked at nine. By then the customer has left, so the plate goes in the bin. The chef is working flat out, cooking at exactly the same rate as always, and **producing nothing anyone eats**, because by the time each dish is ready the person who ordered it has gone.

The kitchen has not failed. It has reached a state where all of its work is wasted, which is worse than failing, because failing would at least have been obvious.

There were two better moves available at eight o'clock.

The first is the waiter telling the fifteenth table, at the door, "I am sorry, the kitchen is full tonight." That customer is unhappy, and leaves in thirty seconds rather than ninety minutes, and the fourteen tables already seated get their food on time. That is **load shedding**.

The second is for the waiters to stop walking to the kitchen at all once they can see the rail is full, and to check again in a few minutes rather than on every order. That is a **circuit breaker**.

---

### The proper terms

#### An unbounded queue converts a throughput problem into a latency problem

This is the sentence that answers the interview question, and it is worth saying slowly.

When demand exceeds capacity, something has to give. Without a queue, the excess requests are rejected, and the system serves what it can. With an unbounded queue, nothing is rejected, so the excess accumulates, and what gives instead is **latency**, which rises without limit.

Little's Law again, rearranged:

$$W = \frac{L}{\lambda}$$

If the queue holds $L$ items and the server drains $\lambda$ per second, the wait is their ratio. A queue of 10,000 in front of a service doing 500 a second is a twenty second wait, and every one of those 10,000 callers has a timeout shorter than that.

So the work is done and thrown away. The service is at 100% CPU, completing requests successfully, and its goodput, the useful work per second, is **zero**. People call this a congestion collapse, and the reason it surprises people is that every individual component is behaving correctly.

**A queue absorbs a burst. It cannot absorb a sustained overload.** If arrivals exceed service rate for any length of time, the only question is how much latency accrues before something breaks, and an unbounded queue answers "as much as you like".

#### Bounded queues, and what to do when they are full

So bound the queue. Pick a depth from the latency you are willing to tolerate: at 500 requests a second and a 200ms acceptable wait, the queue should hold about 100.

Now the interesting question. The queue is full and a request arrives. What happens?

Rejecting it immediately with a 503 is **load shedding**, and it is almost always right. The alternatives are worse. Blocking the caller pushes the queue into the caller's memory, which is how overload travels upstream. Dropping silently leaves the caller waiting for a response that will never come, which is the hang we spent the last page eliminating.

There is a second trick worth knowing. If a request has been in the queue longer than its deadline, **do not process it**. Check the deadline at the moment you pick the item up, and discard it if there is no time left. This is close to free and it is the single most effective way to recover from a backlog, because the service stops spending capacity on work nobody is waiting for.

Some systems go further and use a **LIFO** queue under stress. It sounds unfair, and it is, but when a backlog exists the newest request is the one most likely to still have a caller attached. FIFO under overload serves the oldest requests, which are exactly the ones that have already timed out.

#### Shed by value, not at random

If you must reject 10% of traffic, you get to choose which 10%.

A health check, a payment, and a recommendation carousel are not equally important. Tag traffic with a priority and shed from the bottom. Interviewers like a concrete example here: during a sale, a retailer should drop personalised recommendations and "customers also bought" long before it drops checkout. The site looks plainer and it still takes money.

The other dimension is **degradation**. Rejecting is not the only option. Serving a cached, slightly stale answer, or a generic non-personalised one, costs far less than the real computation and the user often cannot tell. A good answer to an overload question includes at least one thing the service can serve more cheaply rather than not at all.

#### The circuit breaker

Shedding protects you from your callers. A circuit breaker protects your dependencies from you, and protects you from waiting on them.

It is a small state machine wrapped around calls to one dependency.

**Closed** is normal. Calls pass through. Failures and successes are counted.

**Open** is reached when the failure rate over a recent window crosses a threshold. Calls do not go through at all. They fail immediately, with no network wait, which returns your workers instantly and stops you adding load to something already struggling. The breaker stays open for a cooldown, typically tens of seconds.

**Half open** is the state that makes it work. After the cooldown, the breaker lets a **small number** of trial calls through. If they succeed, it closes and normal service resumes. If they fail, it opens again and the cooldown restarts, usually longer than the last one.

Half-open exists because the alternative is bad in both directions. Without it, the breaker either stays open forever, requiring a human to notice, or it slams fully closed after the cooldown and sends the entire traffic of the service at a dependency that has been up for one second. The point of half open is that **recovery is tested with a trickle, not with the full load.**

#### Thresholds people get wrong

Trigger on a **rate** over a window, not a count. "Five failures" fires during a quiet minute when five requests happened to fail out of eight, and does not fire during a busy minute when five hundred failed out of a hundred thousand.

Require a **minimum volume** before the breaker can trip. Two failures out of two requests is 100% and means nothing.

Count **slow** as failed. A dependency answering successfully in nine seconds is damaging you exactly as much as one returning errors. If the breaker only counts exceptions, the most dangerous failure mode is the one it ignores.

Keep the breaker **per dependency**, and often per instance. One breaker across everything means a single sick downstream host opens the circuit to a healthy cluster.

---

### In code

A breaker with the three states, a rate threshold, a volume floor, and slow-as-failure.

```python
import time, random

class Breaker:
    def __init__(self, threshold=0.5, volume=20,
                 cooldown=10, slow=1.0, probes=3):
        self.threshold = threshold  # failure rate to trip
        self.volume = volume        # minimum to judge on
        self.cooldown = cooldown
        self.slow = slow            # slower than this fails
        self.probes = probes
        self.state = "closed"
        self.calls, self.failures = 0, 0
        self.opened_at = 0
        self.trials = 0

    def _trip(self):
        self.state = "open"
        self.opened_at = time.time()
        self.calls, self.failures = 0, 0

    def call(self, fn):
        if self.state == "open":
            if time.time() - self.opened_at < self.cooldown:
                # No network wait at all: this is the line
                # that gives the worker back immediately.
                raise CircuitOpen()
            self.state = "half-open"
            self.trials = 0

        if self.state == "half-open":
            # Only a trickle is allowed to test recovery.
            if self.trials >= self.probes:
                raise CircuitOpen()
            self.trials += 1

        started = time.time()
        try:
            result = fn()
        except Exception:
            self._record(False)
            raise
        # A slow success is a failure. Leaving this out is
        # the most common bug in a hand-rolled breaker.
        self._record(time.time() - started < self.slow)
        return result

    def _record(self, ok):
        if self.state == "half-open":
            if ok and self.trials >= self.probes:
                self.state = "closed"
                self.calls, self.failures = 0, 0
            elif not ok:
                self._trip()
            return

        self.calls += 1
        if not ok:
            self.failures += 1
        # Rate over a window, never a raw count, and never
        # before there is enough traffic to judge on.
        if self.calls >= self.volume:
            rate = self.failures / self.calls
            if rate >= self.threshold:
                self._trip()
```

The two lines worth pointing at in an interview are `raise CircuitOpen()` with no call behind it, which is what returns the worker, and `time.time() - started < self.slow`, which is what makes the breaker notice the failure mode that actually hurts.

---

### What they ask next

**"What do you return when the breaker is open?"**
Whatever you can serve without the dependency. A cached value, a default, a reduced version of the page, or a clear error. The worst answer is a 500 with no thought behind it, because the breaker opening is a predicted event and you had time to decide. This is where fallbacks belong: a recommendation service that is open should return the generic top ten, not nothing.

**"How do you pick the cooldown?"**
Long enough that the dependency has a chance to recover, short enough that you are not down after it has. Ten to thirty seconds is typical, and increasing it on repeated failure is better than a fixed value. The thing to avoid is a cooldown shorter than the dependency's restart time, which produces a breaker that is permanently half open and a dependency that is permanently being probed.

**"Is shedding not just failing?"**
It is failing deliberately, early, and selectively, which is different from failing accidentally, late, and uniformly. The measure is goodput. A service that accepts everything and completes nothing has worse goodput than one that rejects a third and completes two thirds. Shedding is how you choose which requests succeed instead of letting a queue choose for you.

**"Where should the shedding happen?"**
As early as possible, which is usually the load balancer or the edge proxy, because work rejected there has cost you almost nothing. Shedding deep inside a service means you already paid for parsing, authentication and a database connection before deciding the request was not worth serving.

**"How does this interact with autoscaling?"**
Shedding is the thing that keeps the service alive during the minutes autoscaling takes to add capacity. They solve the same problem on different timescales: shedding in milliseconds, scaling in minutes. A design with only autoscaling has no answer for the first two minutes of a spike, which is usually the part that hurts.

**The common wrong answer** is "add a queue so we do not drop requests". That converts a problem you can see into one you cannot, and ends with full CPU and zero useful output.

---

### Say this in the interview

*"The reason the queue made it worse is that an unbounded queue turns a throughput problem into a latency problem, and latency has no limit. If arrivals exceed service rate for any sustained period, the backlog grows, and by Little's Law the wait is the backlog divided by the drain rate. Once that wait passes the clients' timeouts, every request the service completes is thrown away by a caller who already gave up. The service is at a hundred percent CPU with zero goodput, and nothing in it looks broken.*

*So I would bound the queue, and size it from the latency I am willing to accept rather than from memory. When it is full I shed: reject immediately with a 503 so the caller learns in a millisecond instead of twenty seconds. I would also check the deadline when picking work off the queue and discard anything already expired, because that is nearly free and it is the fastest way out of a backlog.*

*Shedding should be by value, not at random. I would tag traffic by priority and drop the recommendations before the checkout, and where I can I would degrade rather than reject, so a stale cached answer goes out instead of an error. And I would shed at the edge, because a request rejected at the load balancer has cost me nothing.*

*Separately I would put a circuit breaker around each dependency. Closed it passes calls and counts outcomes over a window; if the failure rate crosses a threshold with enough volume behind it, it opens and fails calls instantly with no network wait, which is what hands my workers back. After a cooldown it goes half open and lets a few trial calls through, and only closes if they succeed. Half open is the important state, because the alternative is sending full production traffic at something that has been alive for one second.*

*Two details I would be specific about: the threshold is a rate over a window with a minimum volume, never a raw count, and a slow success counts as a failure. A dependency answering in nine seconds hurts me exactly as much as one returning errors, and a breaker that only counts exceptions is blind to the failure mode that actually takes services down."*
