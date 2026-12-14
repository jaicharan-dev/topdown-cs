---
id: 8-availability-and-redundancy
title: "Availability, Redundancy and the Single Point of Failure"
description: "What four nines actually costs you in minutes, why dependencies multiply and replicas do not, and the correlated failures that make the arithmetic a lie"

sidebar_position: 8
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>

> **Interview Question:** "You are asked for 99.99% availability. Your service calls five dependencies, each of which promises 99.9%. Is the target achievable? Show me the arithmetic, then tell me where the arithmetic is wrong."

---

### Picture it

A string of fairy lights, the old kind.

Twenty bulbs wired in series. Each one is good: it works 999 days out of a thousand. The string works only when every bulb works, so the chance the whole string lights is not 99.9%. It is 99.9% multiplied by itself twenty times, which is about 98%.

You have twenty excellent bulbs and a mediocre string. Nobody did anything wrong, and the string is still dark for a week a year.

Now wire two bulbs **side by side** in each socket, so the socket works if either bulb works. A socket fails only when both of its bulbs fail at once, and that is one in a million rather than one in a thousand. The string goes from dark for a week a year to dark for a minute.

Two wiring diagrams, the same bulbs, a thousandfold difference in the result.

Everything on this page is that picture. **Things in series multiply their availability and get worse. Things in parallel multiply their unavailability and get better.** The job of a system designer is to notice which of the two you have built, because it is usually not the one you intended.

---

### The proper terms

#### What the nines actually buy

Availability is the fraction of time a system is usable. The percentages are easier to reason about as time, so learn this table and quote it:

| Availability | Down per year | Down per month | Down per week |
| --- | --- | --- | --- |
| 99% (two nines) | 3.65 days | 7.3 hours | 1.7 hours |
| 99.9% (three) | 8.8 hours | 43 minutes | 10 minutes |
| 99.99% (four) | 52 minutes | 4.4 minutes | 1 minute |
| 99.999% (five) | 5.3 minutes | 26 seconds | 6 seconds |

The useful thing this table does is make a target concrete. Four nines means your **total** budget for everything in a year, including deploys that go wrong, certificate expiries, a bad migration and the afternoon a cloud region had a problem, is under an hour. Five nines means that if a human has to be paged, read a dashboard and decide anything, you have already missed it. Five nines is not an operational target, it is an architectural one: it can only be met by automatic failover.

#### Series: dependencies multiply

If your service needs all of $n$ dependencies, and each is up with probability $a_i$:

$$A = \prod_{i=1}^{n} a_i$$

Five dependencies at 99.9% gives $0.999^5 \approx 0.995$, which is 99.5%, or about **44 hours a year**. The target was 52 minutes. You are off by a factor of fifty before writing a line of your own code, and your own code has not been counted yet.

This is the first half of the interview answer, and the conclusion is blunt: **you cannot be more available than the product of the things you require.** A chain of hard dependencies has a ceiling, and no amount of effort inside your own service raises it.

#### Parallel: redundancy multiplies the failures instead

Put $k$ copies of something where any one is enough. It is down only when all $k$ are down:

$$A = 1 - (1 - a)^k$$

Two 99.9% replicas give $1 - 0.001^2 = 99.9999\%$. Three give nine nines.

Those numbers are absurd, and knowing **why** they are absurd is the second half of the answer.

#### Where the arithmetic is a lie

The multiplication assumes failures are independent. Almost nothing in a real system fails independently.

**Shared fate.** Two replicas on one host, one rack, one power feed, one availability zone. The formula says one in a million. The rack says one in a thousand, because the rack is the thing that fails.

**Shared cause.** Both replicas run the same build. A bad deploy reaches both. A poisoned input crashes both, in the same way, at the same instant. Redundancy protects against hardware dying. It does not protect against a bug, and most outages are not hardware.

**Correlated load.** One of two replicas fails, and the survivor now takes all the traffic. If it was running above half capacity, it is now overloaded, and it fails for a reason caused by the first failure. Redundancy that is not sized for the loss of a unit is a mechanism for converting one failure into two. This is the quiet one, and naming it is a strong signal.

**The thing in front.** Two replicas behind one load balancer gives you one load balancer. The redundancy you added sits behind a component you did not.

So the honest version of the parallel formula has a floor:

$$A \approx 1 - \left[(1-a)^k + c\right]$$

where $c$ is the probability of whatever takes all of them at once. Past a certain point, adding replicas changes nothing, because $c$ dominates. **The third replica buys much less than the second, and the fifth buys nothing.**

#### Hard and soft dependencies

The way out of the series ceiling is not better dependencies. It is fewer required ones.

A **hard** dependency is one whose failure fails your request. A **soft** dependency is one you can proceed without.

Of five dependencies, perhaps two are genuinely hard, the database and the auth service. The other three, recommendations, the fraud score, the analytics write, can be allowed to fail. If recommendations are down, the page renders without them. If the fraud score times out, you fall back to a rule rather than a model. If the analytics write fails, you drop it on the floor and nobody notices.

Rerun the arithmetic with two hard dependencies at 99.9% and your own service at 99.95%: $0.999^2 \times 0.9995 \approx 99.75\%$. Still short of four nines, but you have moved from 44 hours to 22, and you did it by changing which failures are allowed to matter rather than by making anything more reliable.

**Converting hard dependencies into soft ones is the highest leverage availability work there is.** Caching a dependency's answer, holding a stale copy, having a static fallback, making the write asynchronous: each one removes a term from the product.

#### Finding the single point of failure

A single point of failure is any component whose failure takes the system down. Finding them is a mechanical exercise, not an inspired one: list every component on the request path and ask what happens if it disappears.

The ones people miss are rarely the application servers.

The load balancer itself. The DNS the client resolves through. The single primary database, where replicas handle reads and every write still goes to one machine. The certificate authority and the certificate's expiry date. The config service. The service discovery registry. The deployment pipeline, which is a single point of failure for **recovery** even when it is not one for serving. And the one everybody forgets: a shared library, or a shared cache, or a shared queue that every service happens to use.

---

### In code

Availability arithmetic, written out, including the correlation term people leave off.

```python
def series(parts):
    """All required: availabilities multiply."""
    a = 1.0
    for p in parts:
        a *= p
    return a


def parallel(a, k, correlated=0.0):
    """Any one is enough. `correlated` is the chance that
    something takes all k at once: a shared rack, a shared
    deploy, a shared bug. It is the floor, and in real
    systems it dominates beyond two or three replicas."""
    return 1.0 - ((1.0 - a) ** k + correlated)


def downtime(a):
    minutes = (1 - a) * 365 * 24 * 60
    return f"{minutes:.0f} min/year"


hard = [0.999, 0.999]        # database, auth
soft = [0.999, 0.999, 0.999] # recs, fraud, analytics
mine = 0.9995

print(downtime(series(hard + soft + [mine])))
# 2638 min/year: every dependency treated as required

print(downtime(series(hard + [mine])))
# 1314 min/year: three made optional, half the downtime

print(downtime(parallel(0.999, 2)))
# 0 min/year, which is the number that is not true

print(downtime(parallel(0.999, 2, correlated=0.0002)))
# 105 min/year, once a shared cause is admitted
```

The last two lines are the argument. A model with no correlation term predicts perfection from two replicas. A model with a small, realistic one predicts an hour and three quarters, and the real system agrees with the second.

---

### What they ask next

**"How do you measure availability?"**
Not with pings. Measure the fraction of **real user requests** that succeeded within an acceptable time: successful requests over total requests, with slow counting as failed. A health check endpoint returning 200 while every real request fails is a very common way to have a green dashboard during an outage.

**"What is the difference between availability and durability?"**
Availability is whether you can reach the data now. Durability is whether the data still exists. They are independent, and durability targets are much higher because the failure is permanent: object stores advertise eleven nines of durability and about four of availability. A region being unreachable for an hour is an availability event. A disk losing the only copy is a durability event, and no amount of uptime fixes it.

**"Is more replicas always better?"**
No, for three reasons. The marginal benefit collapses once correlated failure dominates. Each replica adds coordination cost, and for anything requiring consensus the latency of a write rises with the quorum size. And replicas cost money, which is a real constraint that interviewers respect you for mentioning.

**"How do you get to four nines when your cloud provider offers less?"**
By being redundant across their failure domains, which means multiple availability zones at a minimum, and accepting that above a certain level you are buying independence rather than uptime. You also stop requiring things: a design that can serve from cache during a database failover has a different availability than one that cannot.

**"What about planned maintenance?"**
It comes out of the same budget unless your users agreed otherwise, and 52 minutes a year does not leave room for a monthly maintenance window. Four nines implies deployments that do not take the service down, which means rolling or blue-green releases, backward compatible migrations, and the ability to roll back without a restore.

**The common wrong answer** is to compute $0.999^5$, state that the target is impossible, and stop. The arithmetic is the easy half. The interesting half is that most of those five dependencies did not have to be required.

---

### Say this in the interview

*"Taken literally, no. Five dependencies at three nines each multiply, because I need all of them, so 0.999 to the fifth is about 99.5%, which is forty four hours a year. The target is fifty two minutes. So I am off by a factor of about fifty before counting my own service at all, and the general rule is that you cannot be more available than the product of everything you require.*

*But that calculation assumes all five are hard dependencies, and that is usually the thing worth challenging. If two are genuinely required, the database and auth, and the other three are recommendations, a fraud score and an analytics write, then I can design so those three failing does not fail the request. Recommendations fall back to a generic list, the fraud score falls back to a rule, the analytics write goes to a queue or gets dropped. That removes three terms from the product and roughly halves my downtime without making anything more reliable. Turning hard dependencies into soft ones is the highest leverage availability work available.*

*On the redundancy side, parallel components multiply unavailability instead, so two 99.9% replicas look like six nines. I would not say that number out loud without the caveat, because it assumes independence and real failures are correlated. Both replicas are usually in the same rack or zone, they run the same build so a bad deploy hits both, and if one dies the other inherits its traffic and can fail from the overload. That last one turns one failure into two, and it is why I would size redundancy so that losing a unit still leaves headroom, not just so that a spare exists.*

*Practically, four nines means under an hour a year for everything including deploys, so it implies no maintenance windows, rolling releases, backward compatible migrations and automatic failover rather than a human reading a dashboard. And I would measure it as the share of real user requests that succeeded quickly, not as a health check, because a health check returning 200 during an outage is the most common way to be wrong about this."*
