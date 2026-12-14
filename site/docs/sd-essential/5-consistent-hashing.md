---
id: 5-consistent-hashing
title: "Consistent Hashing"
description: "Why adding one server to a ten server cache moves ninety percent of the keys, the ring that fixes it, and the virtual nodes without which the ring is badly unbalanced"

sidebar_position: 5
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>

> **Interview Question:** "You have a cache spread over ten servers, and you choose the server for a key with `hash(key) % 10`. Traffic grows and you add an eleventh server. What happens in the next minute? Now design it so that does not happen."

---

### Picture it

A left luggage office with ten shelves.

The clerk never writes anything down. To decide where your bag goes, he adds up the letters of your name, divides by ten, and uses the remainder. Shelf 3, every time, for as long as your name does not change. Anyone who knows the rule can find any bag without searching, and that is why the rule is good.

An eleventh shelf arrives.

The rule is now divide by eleven. Your name has not changed, but your remainder has. So has nearly everyone else's. The bags did not move, so almost every bag is now on a shelf where nobody will look for it, and the only way to fix the office is to pick up roughly ten bags in eleven and carry them somewhere new.

One shelf was added. Ninety percent of the work in the room changed hands.

Now change the rule. Stand the shelves in a circle instead of a line. Give every shelf a position on the circle, and give every bag a position too, worked out from its name. A bag belongs to the first shelf you meet walking clockwise from where the bag landed.

Add a twelfth shelf anywhere on the circle. Every bag that used to walk past that spot now stops earlier. Nothing else in the room notices. One shelf arrived and one shelf's worth of bags moved.

That circle is consistent hashing, and the whole of it is in that picture.

---

### The proper terms

#### Why modulo is worse than it looks

With $N$ servers and `hash(key) % N`, going to $N+1$ servers keeps a key in place only when the two remainders happen to agree. That happens for about one key in $N+1$.

So the fraction of keys that **move** is roughly:

$$\frac{N}{N+1}$$

Ten servers to eleven moves about 91% of keys. A hundred to a hundred and one moves about 99%. The problem gets worse as the cluster grows, which is the opposite of what you want from a scaling strategy.

Ask yourself what "moves" means for a cache. Every moved key is a miss. The database behind the cache now receives, in the space of a few seconds, the read load it has been protected from since the last restart. **Adding a server to a cache is how people take down the database the cache was buying headroom for.** The server was added because load was high, which is exactly when there is no headroom to absorb it.

#### The ring

Pick a hash function with a wide output, say 128 bits, and treat its range as a circle: the largest value sits next to zero.

Place each server on the circle by hashing something stable about it, usually `"cache-07"` or its address. Place each key on the circle by hashing the key. A key is owned by the first server at or clockwise from the key's position.

Adding a server inserts one new point. It takes over the arc between itself and the previous server going anti-clockwise, and that arc belonged to exactly one other server. Removing a server hands its arc to the next one clockwise. In both cases the expected share of keys that move is:

$$\frac{1}{N+1}$$

Eleven servers instead of ten now moves about 9% of keys rather than 91%. That is the result the whole structure exists for, and the rest of this page is about the ways it is not quite true yet.

#### One point per server is badly unbalanced

Here is the part most answers leave out, and it is the part that gets asked about.

If each server is a single point on the circle, the arcs between those points are not equal. They are the gaps between $N$ random points on a circle, and random points clump. With ten servers, it is ordinary for the largest arc to be four or five times the smallest. One server holds five times the keys of another, which means five times the memory and five times the traffic.

It is also fragile in a specific way. When a server fails, its entire arc goes to one neighbour. That neighbour's load does not rise by a tenth, it roughly doubles. So the failure of one node is quite likely to overload the next one, which then fails and doubles the one after it.

#### Virtual nodes

The fix is to stop putting each server on the circle once.

Put each server on the circle a few hundred times, at positions derived from `"cache-07#0"`, `"cache-07#1"`, and so on. These points are called **virtual nodes**, or vnodes. The ring now has, say, 2,000 points for ten servers, and each server owns two hundred small arcs scattered all the way round instead of one large one.

Two things improve at once, and they are worth separating because interviewers ask for both.

**Balance.** Averaging two hundred random arcs instead of trusting one makes the totals converge. The spread between the busiest and quietest server drops from several times to a few percent.

**Failure spreading.** When a server dies, each of its two hundred arcs goes to whichever server follows that particular arc. Those successors are two hundred different draws, so its load is shared across the whole cluster rather than dumped on one neighbour. The cascade described above stops being possible.

Virtual nodes also give you something that pure hashing cannot: **weights**. A machine with twice the memory gets twice the virtual nodes and therefore about twice the keys. A heterogeneous cluster is otherwise very hard to balance.

#### What it does not fix

Consistent hashing distributes **keys** evenly. It has nothing to say about how often each key is requested.

If one key is a celebrity's profile and takes 30% of your traffic, that key is one point on the circle and it lands on one server. Every virtual node in the world will not help, because the problem is not key distribution, it is request distribution. The answers to that are different: replicate the hot key to several servers and pick one at random on read, or put a small in-process cache in front so the hot key is answered before the ring is consulted at all.

Knowing that consistent hashing does not solve hot keys is a stronger signal than knowing how the ring works.

---

### In code

A ring with virtual nodes. The whole structure is a sorted list and a binary search.

```python
import bisect, hashlib

def h(value):
    digest = hashlib.md5(value.encode()).digest()
    return int.from_bytes(digest[:8], "big")


class Ring:
    def __init__(self, vnodes=200):
        self.vnodes = vnodes
        self.points = []     # sorted hash positions
        self.owner = {}      # position -> server name

    def add(self, server, weight=1):
        # Weight multiplies the vnode count, which is how a
        # bigger machine is given a bigger share.
        for i in range(self.vnodes * weight):
            p = h(f"{server}#{i}")
            bisect.insort(self.points, p)
            self.owner[p] = server

    def remove(self, server):
        for p in [p for p, s in self.owner.items()
                  if s == server]:
            self.points.remove(p)
            del self.owner[p]

    def get(self, key):
        if not self.points:
            return None
        # The first point at or clockwise from the key.
        i = bisect.bisect_left(self.points, h(key))
        # Past the end means wrap to the start: it is a
        # circle, and this line is the only place that
        # matters.
        if i == len(self.points):
            i = 0
        return self.owner[self.points[i]]

    def replicas(self, key, n):
        # Walk clockwise collecting DISTINCT servers. Without
        # the distinct check, two replicas of the same key can
        # land on one machine and the copy is worthless.
        i = bisect.bisect_left(self.points, h(key))
        out = []
        for step in range(len(self.points)):
            p = self.points[(i + step) % len(self.points)]
            s = self.owner[p]
            if s not in out:
                out.append(s)
            if len(out) == n:
                break
        return out
```

`get` is $O(\log V)$ where $V$ is the number of virtual nodes, which is a few microseconds and is never the thing that is slow.

Two details in that code are worth saying out loud in an interview. The wrap at the end of `get` is the line that makes it a circle rather than a line. And `replicas` collecting **distinct** servers is a real bug if you skip it: consecutive points on the ring often belong to the same machine, so a naive "take the next three points" can put all three copies of a key on one host.

---

### What they ask next

**"How many virtual nodes should you use?"**
A hundred to a few hundred per server is the normal range, and the reasoning is that balance improves with the square root of the count. Going from 1 to 100 cuts the imbalance by about ten times. Going from 100 to 10,000 cuts it by ten times again, but now the ring holds a hundred thousand points, every membership change costs more, and the ring itself takes real memory. A few hundred sits where the curve flattens.

**"How do you replicate with this?"**
Walk clockwise from the key and take the next $R$ **distinct** servers. This is what Dynamo and Cassandra do, and it is why the preference list in those systems is defined the way it is. If you want copies in different racks or regions, the walk skips candidates that share a failure domain with one already chosen.

**"A server goes down for thirty seconds and comes back. What happened to its keys?"**
With a cache, nothing serious: its arcs were served by successors, which missed and repopulated, and when it returns it takes its arcs back holding stale or empty data. With a **datastore** this is the hard case, because writes landed somewhere else while it was away. That is what hinted handoff exists for: the successor records that it is holding data on behalf of the absent node, and hands it back on return. If you are asked about consistent hashing for storage rather than cache, this is where the real difficulty lives.

**"Does this solve hot keys?"**
No, and say so plainly. It balances keys, not requests. One extremely popular key is one point on the ring. Fix it with replication of that key plus random read selection, or with a small local cache in front of the ring.

**"Is there anything simpler?"**
Yes, and it is worth knowing. **Rendezvous hashing** computes `hash(key + server)` for every server and picks the highest score. It needs no ring, no virtual nodes, and it balances well, at the cost of $O(N)$ per lookup rather than $O(\log V)$. For a few dozen servers that cost is nothing, and the code is five lines. **Jump consistent hash** is smaller and faster still, but it can only number buckets $0$ to $N-1$, so it cannot express "remove server 4 and keep the rest", which makes it a poor fit when machines fail individually.

**The common wrong answer** is describing the ring, stopping, and never mentioning virtual nodes. The ring alone is unbalanced and cascades on failure. The second most common is claiming it solves hot keys.

---

### Say this in the interview

*"The problem with `hash(key) % N` is that N is in the formula, so changing N changes almost every answer. Going from ten servers to eleven relocates about ninety percent of keys, and for a cache every relocated key is a miss. So the moment you add capacity because load is high, you send the full read load to the database, which is the one moment it has no headroom. The damage also gets worse as the cluster grows, which is backwards.*

*Consistent hashing puts the servers and the keys on the same circle, and a key belongs to the first server clockwise from it. Adding a server inserts one point and takes over one arc, so only about one key in N+1 moves. Removing one gives its arc to the next server clockwise.*

*I would not put each server on the ring once, though, and this is the part that matters in practice. N random points leave very uneven gaps, so one server can easily hold several times another, and when a server dies its whole arc lands on a single neighbour and roughly doubles that neighbour's load, which is how one failure becomes two. So each server goes on the ring a couple of hundred times as virtual nodes. Averaging many small arcs makes the balance tight, and when a server dies its two hundred arcs are inherited by two hundred different successors, so the load spreads across the cluster instead of falling on one machine. Virtual nodes also let me weight an unequal cluster, since a machine with twice the memory gets twice the points.*

*For replication I walk clockwise and take the next R distinct servers, and distinct is load bearing, because neighbouring points often belong to the same host and three copies on one machine is not three copies.*

*The thing I would be clear about is what this does not do. It balances keys, not traffic. A single very hot key is a single point on the ring, and no amount of virtual nodes changes that. For that I would replicate the key itself across several nodes and pick one at random on read, or keep a small in-process cache in front. And if the cluster is small, rendezvous hashing gets the same balance in about five lines with no ring at all, at O(N) per lookup, which for thirty servers is free."*
