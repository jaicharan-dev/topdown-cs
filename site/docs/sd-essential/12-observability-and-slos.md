---
id: 12-observability-and-slos
title: "Observability and SLOs"
description: "Why averages hide every outage worth knowing about, why you cannot average percentiles, and the error budget that turns reliability from an argument into a number"

sidebar_position: 12
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>

> **Interview Question:** "Your dashboard shows average latency at 80ms and CPU at 40%, and it has looked like that all week. Support is being told by customers that the site is unusable. Both are telling the truth. Explain how, and tell me what you would have built instead."

---

### Picture it

A hospital that reports one number: the average waiting time, which is twenty minutes.

Twenty minutes is good. The board is pleased. The number has been twenty minutes for a year.

Inside, ninety people out of a hundred are seen in five minutes, and ten wait four hours. The mean of those is twenty minutes, exactly as reported, and the report is arithmetically correct and completely useless. The ten people waiting four hours are the entire story, and the average is the one statistic guaranteed to hide them.

Worse, the average hides them **more** as the hospital grows. Double the patients and add a few more four hour waits and the mean barely moves, because it is being held down by the ninety.

Now report instead: half of patients are seen within four minutes, ninety nine in a hundred within twenty five minutes, and one in a hundred waits over three hours. Nobody is pleased, and everybody now knows what the hospital is actually like.

**The average is a number about your system. A percentile is a number about a person.** Every user is somewhere in that distribution, and the ones who leave are at the top of it.

---

### The proper terms

#### Why the average lies, specifically

Latency distributions are not symmetric. They have a floor, because nothing is faster than the work, and a long tail, because anything can be slow. The mean sits near the floor and tells you about the fast majority.

Three concrete ways the dashboard in the question can be honest and useless at once.

**One endpoint in forty is broken.** It is 2.5% of traffic at 20 seconds, and the other 97.5% at 30ms. The mean is 530ms, barely different from 80ms if traffic is distributed slightly differently. The p99 is 20 seconds.

**One customer is suffering.** A large tenant whose queries hit an unindexed path. They are 1% of requests and 100% of the complaints, and they are invisible in every aggregate that is not broken down by tenant.

**CPU at 40% is an average over machines.** Two hosts out of twenty are pinned at 100% and serving errors. The fleet average says 40%, and the load balancer keeps sending them traffic.

The lesson in all three is the same: **aggregates hide minorities, and outages begin as minorities.**

#### You cannot average percentiles

This is the detail that separates people who have operated a system from people who have read about one, and it is worth saying unprompted.

If host A has a p99 of 100ms and host B has a p99 of 200ms, the fleet p99 is **not** 150ms. There is no arithmetic that recovers it, because a percentile is a property of a distribution and you have thrown the distribution away.

Averaging percentiles always understates the real one, and it understates it worst when one host is in trouble, which is exactly when you are looking.

The fix is to store **histograms** rather than computed percentiles. Each host reports bucket counts, buckets add up across hosts, and the percentile is computed at query time from the merged histogram. This is why Prometheus histograms exist and why their output looks like a pile of counters instead of a number.

#### The three signals, and what each is for

**Metrics** are cheap numbers over time: counters, gauges, histograms. They answer "is something wrong" and "has it got worse". Their cost is bounded by the number of time series, not by traffic, so they can cover everything. Their weakness is cardinality: adding a label with a user ID in it creates a series per user and takes the system down.

**Logs** are detailed events. They answer "what exactly happened to this request". Their cost scales with traffic, so at high volume they are sampled or dropped. Structured logs, meaning key-value fields rather than sentences, are the difference between a log you can query and a log you can only read.

**Traces** follow one request across services, as a tree of spans with timings. They answer "where did the nine seconds go", which neither of the other two can. In a system with more than a handful of services, this is the signal that turns an all-hands debugging session into a two minute look.

The relationship people miss: **a trace ID in every log line is what joins them.** Without it you have three systems. With it you have one, and you can go from a slow trace to the exact log lines of the slow span.

#### Monitor what users feel

Pick symptoms over causes. CPU, memory and queue depth are causes, and they are useful during an investigation. They are poor alerts, because high CPU is often fine and low CPU during an outage is common.

The four golden signals, and they are worth being able to list:

**Latency**, at percentiles, with successful and failed requests separated, because a fast 500 flatters your latency graph.

**Traffic**, requests per second, which gives every other number context.

**Errors**, including the ones that return 200 with a broken body.

**Saturation**, how full the most constrained resource is, which is the leading indicator of the other three.

#### SLI, SLO, SLA

An **SLI** is the measurement: the proportion of requests served successfully in under 300ms.

An **SLO** is the target for it: 99.9% over 28 days. Internal, chosen by you.

An **SLA** is a contract with money attached, and it should always be looser than the SLO, so you find out you are in trouble before a customer does.

Write the SLI carefully, because the wording is the whole thing. "99.9% of requests succeed" says nothing about speed, and a service that answers everything in nine seconds meets it. **Good SLIs are a ratio of good events to valid events, with "good" defined by both correctness and latency.**

#### Error budgets

An SLO of 99.9% over 28 days is permission to fail 0.1% of requests. That permission is the **error budget**, and it is about 40 minutes of total failure in those 28 days.

This reframes the argument everybody has. Reliability work versus feature work stops being a matter of opinion and becomes a matter of a remaining balance.

Budget left, you ship. You can take risks, deploy on a Friday, run an experiment, because the budget exists to be spent and an unspent budget means the SLO is too loose and you are over-investing in reliability nobody asked for.

Budget gone, feature work stops and reliability work starts, by prior agreement, until the window rolls forward.

This is the most useful idea in the whole topic, and it is the one candidates most often have not heard of.

#### Alert on the budget, not on the spike

Alerting on a threshold produces alerts nobody reads. A five minute blip at 2am wakes somebody for an incident that resolved itself.

Alert on **burn rate**: how fast the error budget is being consumed relative to the window. Burning at fourteen times the normal rate exhausts a 28 day budget in two days, and that deserves a page now. Burning at twice the rate deserves a ticket in the morning.

Use two windows together, a short one and a long one, and require both. The long window stops a brief spike from paging, the short one stops you waiting hours to notice a real outage. **Every alert should be actionable and should correspond to a user visible problem**, and an alert that fires when nothing is wrong trains people to ignore the one that matters.

---

### In code

Instrumentation that answers the question in the title.

```python
from prometheus_client import Counter, Histogram

# Buckets chosen around the SLO threshold, not spread
# evenly. If the target is 300ms, the useful resolution is
# near 300ms: that is where the question is decided.
LATENCY = Histogram(
    "http_request_seconds",
    "Request latency",
    ["route", "method", "status_class"],
    buckets=[.01, .05, .1, .2, .3, .5, 1, 2, 5, 10],
)

REQUESTS = Counter(
    "http_requests_total", "Requests",
    ["route", "method", "status_class"],
)


def observe(request, response, seconds):
    labels = dict(
        # The ROUTE pattern, never the resolved path. Using
        # /users/8141 creates one time series per user and
        # is how people take down their metrics system.
        route=request.route_pattern,
        method=request.method,
        status_class=f"{response.status // 100}xx",
    )
    REQUESTS.labels(**labels).inc()
    LATENCY.labels(**labels).observe(seconds)


def log_line(request, response, seconds):
    # The trace id is what joins this log to the trace and
    # to the metrics. Without it there are three systems.
    logger.info("request", extra={
        "trace_id": current_trace_id(),
        "route": request.route_pattern,
        "status": response.status,
        "duration_ms": round(seconds * 1000),
        "tenant": request.tenant_id,
    })
```

```promql
# The SLI: good events over valid events.
sum(rate(http_request_seconds_bucket{le="0.3",
         status_class!="5xx"}[28d]))
  /
sum(rate(http_request_seconds_count[28d]))

# Fleet p99, computed from merged buckets. This is the
# query that is impossible if hosts report percentiles.
histogram_quantile(0.99,
  sum by (le, route) (
    rate(http_request_seconds_bucket[5m])))
```

The `by (le, route)` is the point. Buckets are summed across every host first, and the percentile is taken from the total, which is the only way to get a fleet percentile that is true.

---

### What they ask next

**"p99 or p999?"**
Depends on traffic and on what sits behind the request. At a million requests a day, p99 is ten thousand requests, which is plenty of people. Also remember that a page making twenty backend calls will hit a backend's p99 on most page loads, so a backend's p99 is close to the user's median experience. That inversion surprises people and is worth stating.

**"How do you find which users are affected without exploding cardinality?"**
Not by adding a user label to metrics. Use exemplars, which attach a sample trace ID to a histogram bucket, so you can click from a slow bucket straight into a real slow request. Or log with the tenant ID and aggregate the logs. Keep high cardinality in logs and traces, and keep metrics low cardinality.

**"What do you sample, and how?"**
Tail-based sampling if you can: buffer the spans of a trace, then decide after it finishes, keeping everything slow or failed and a small percentage of the rest. Head-based sampling, deciding at the start, is cheaper and systematically discards the traces you most want, because the interesting ones are not identifiable at the start.

**"Your SLO is met but customers are unhappy. What happened?"**
Usually one of three. The SLI measures the wrong thing, such as server-side latency when the pain is in the browser. The aggregate hides a segment, such as one region or one large tenant. Or the threshold is wrong and 300ms is simply not fast enough for the interaction. All three are arguments for measuring closer to the user and splitting by the dimensions that correspond to real groups of people.

**"Does an error budget mean you plan to fail?"**
Yes, explicitly, and that is the point. 100% is not a target, it is a refusal to make a trade-off, and the cost of the last fraction of a percent is enormous. A budget makes the trade-off visible and gives both sides a rule they agreed to in advance instead of an argument during an incident.

**The common wrong answer** is listing dashboards and tools. The question is about what you measure and what you do when the number moves, and that is SLIs, percentiles from histograms, and burn rate alerts.

---

### Say this in the interview

*"Both are true because an average is the statistic most likely to hide an outage. Latency distributions have a floor and a long tail, so the mean describes the fast majority and tells you nothing about the tail. If one endpoint in forty is taking twenty seconds, or one large tenant is hitting an unindexed query, that is a hundred percent of the complaints and almost none of the mean. The same applies to CPU at forty percent, which is an average over hosts, and two pinned hosts out of twenty are invisible in it while the load balancer keeps feeding them.*

*So I would measure percentiles rather than averages, split by route and by tenant, and separate successes from errors, because a fast five hundred makes the latency graph look better.*

*One specific thing I would insist on is storing histograms rather than precomputed percentiles. You cannot average percentiles: a p99 of 100 on one host and 200 on another is not 150, and there is no arithmetic that recovers the real number, because a percentile is a property of a distribution. If each host exports bucket counts, the buckets sum across hosts and the percentile is computed from the merged histogram at query time. Averaging percentiles always understates, and it understates worst when one host is sick, which is exactly when you are looking.*

*For signals I would want all three and I would want them joined. Metrics for whether something is wrong, kept low cardinality with route patterns rather than resolved paths. Logs structured with a tenant id for what happened to a specific request. Traces for where the time went across services. The trace id in every log line is what makes them one system instead of three.*

*Then I would define an SLI as good events over valid events, something like the proportion of requests that succeed in under three hundred milliseconds, set an SLO such as 99.9% over 28 days, and treat the remaining 0.1% as an error budget, which is about forty minutes. That turns reliability from an argument into a balance: budget left means we ship features and take risks, budget gone means reliability work takes priority, agreed in advance. And I would alert on burn rate over two windows rather than on a threshold, so a brief blip does not page anyone and a real outage does not take an hour to notice."*
