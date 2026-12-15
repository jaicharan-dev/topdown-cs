---
id: 8-proximity-search
title: "Proximity Search and Matching"
description: "Find the nearest driver looks like a WHERE clause and is not one, because distance is computed from two columns and no B-tree can sort by a value that does not exist yet"

sidebar_position: 8
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Schema Patterns</span>

> **Interview Question:** "Find me the five nearest available drivers. Why can a normal index not answer that? What would you actually store, and is matching a query at all?"

---

### Picture it

Drivers have a latitude and a longitude. Find the nearest five:

```sql
SELECT id, distance(lat, lon, $my_lat, $my_lon) AS d
FROM   drivers
WHERE  available
ORDER  BY d
LIMIT  5;
```

This is correct and it reads every available driver. There is no way around it with the indexes you have, and the reason is worth being precise about.

A B-tree indexes a **value**. `distance(...)` is not a value in any row; it is computed per query, because it depends on where the rider is standing. You cannot index it, because there is a different answer for every possible rider position.

Indexing `lat` and `lon` separately does not rescue it either. An index on `lat` finds a horizontal band of the planet. An index on `lon` finds a vertical one. The database can intersect them, but a composite index on `(lat, lon)` sorts by latitude first, so once it has the band it scans every longitude inside it. You have narrowed a two-dimensional problem with a one-dimensional tool.

### The proper terms

#### Bounding box first, distance second

The cheapest real improvement, and the one to reach for before any extension. Filter to a square using indexable comparisons, then compute exact distance on the survivors.

```sql
-- Roughly: 1 degree of latitude is 111 km everywhere.
-- 1 degree of longitude is 111 km * cos(latitude), so it shrinks
-- towards the poles.
WITH box AS (
  SELECT $lat - ($km / 111.0)                        AS min_lat,
         $lat + ($km / 111.0)                        AS max_lat,
         $lon - ($km / (111.0 * cos(radians($lat)))) AS min_lon,
         $lon + ($km / (111.0 * cos(radians($lat)))) AS max_lon
)
SELECT d.id, haversine(d.lat, d.lon, $lat, $lon) AS km
FROM   drivers d, box b
WHERE  d.available
  AND  d.lat BETWEEN b.min_lat AND b.max_lat
  AND  d.lon BETWEEN b.min_lon AND b.max_lon
ORDER  BY km
LIMIT  5;
```

The `BETWEEN` clauses use an index. The expensive trigonometry runs on a few hundred rows instead of a few million. A square is not a circle, so you get corners, but the final `ORDER BY` sorts them out.

Two things to get right: the longitude conversion depends on latitude and people forget the cosine, and the box must be widened or the query retried if fewer than five results come back.

#### Geohash: two dimensions folded into one

A **geohash** interleaves the bits of latitude and longitude into a single string, so nearby points mostly share a prefix. `tdr1y` is a cell a few kilometres across; `tdr1yk` is a smaller cell inside it.

Store the hash, index it, and a prefix match becomes a cell lookup:

```sql
ALTER TABLE drivers ADD COLUMN geohash TEXT;
CREATE INDEX ON drivers (geohash text_pattern_ops);

SELECT * FROM drivers
WHERE  available AND geohash LIKE 'tdr1y%';
```

One B-tree, no extensions, works in any database including key-value stores. That is why it turns up so often.

The flaw is structural: the grid has edges, and two points either side of one share no prefix despite being metres apart. The standard fix is to query the cell plus its eight neighbours, which the geohash libraries will compute. Cell sizes also jump in steps, so you cannot ask for exactly five kilometres.

**S2** and **H3** are the better-engineered versions of the same idea. S2 projects onto a cube and uses a Hilbert curve, which keeps neighbours closer together; H3 uses hexagons, so every neighbour is the same distance away, which matters for coverage work.

#### A real spatial index

PostGIS gives a geography type and a GiST index, which is an R-tree: it indexes bounding boxes in two dimensions rather than folding them into one.

```sql
CREATE EXTENSION postgis;

ALTER TABLE drivers ADD COLUMN location geography(Point, 4326);
CREATE INDEX drivers_location ON drivers USING GIST (location);

-- Within 5 km, nearest first. The index serves both the filter
-- and the ordering.
SELECT id, ST_Distance(location, $point) AS metres
FROM   drivers
WHERE  available
  AND  ST_DWithin(location, $point, 5000)
ORDER  BY location <-> $point
LIMIT  5;
```

`<->` is the distance operator, and GiST can walk the tree in distance order, so the `LIMIT 5` stops early instead of sorting everything. No cell edges, no grid, correct distances on a spheroid.

The cost is an extension, a type most people have to learn, and GiST being slower to update than a B-tree, which matters when every driver writes a position every four seconds.

#### Which to pick

- **Bounding box.** No new dependencies. Correct. Fine to a few million rows.
- **Geohash.** Still just a B-tree, works anywhere, cheap to write. Accept the edge cases and query neighbours.
- **PostGIS.** The right answer when geography is central: polygons, service areas, routes, correct spherical distance.
- **A purpose-built index in memory.** What ride-hailing at scale actually does, and the next section is why.

#### Matching is not a query

Here is the part that changes the design rather than optimising it.

"Find the nearest driver" is a search. "Assign this rider to a driver" is not. The difference:

- The nearest driver may decline.
- The second-nearest may be two minutes away but already heading this direction.
- A driver must not be offered two rides at once.
- The decision needs to consider the next thirty seconds of requests, not just this one.

None of that is expressible as `ORDER BY distance LIMIT 1`. It is an assignment problem, and it runs in a matching service that holds candidate drivers in memory, batches requests over a short window, and makes allocations.

Which changes what the database is for. It is not answering "who is nearest" on the hot path at all. It holds the durable facts: who the driver is, which ride they were assigned, what the fare was. Live positions, updated every few seconds and worthless ten seconds later, do not belong in a durable table with an index to maintain; they belong in Redis or the matching service's memory.

Writing every position update to Postgres is the mistake this page is really about. Fifty thousand drivers at one update every four seconds is twelve thousand writes a second of data that is obsolete almost immediately, each one updating a GiST index, each one generating WAL, each one replicated.

So: durable facts in the database, ephemeral positions in memory, and the assignment decision in a service that can weigh things a `WHERE` clause cannot express.

### In code

Positions where they belong:

```python
# Ephemeral. Redis GEO commands are a geohash-backed sorted set.
r.geoadd("drivers:live", (lon, lat, driver_id))
r.expire(f"driver:{driver_id}:ping", 30)

candidates = r.geosearch(
    "drivers:live",
    longitude=rider_lon, latitude=rider_lat,
    radius=3, unit="km", sort="ASC", count=20,
)
```

Durable facts where they belong:

```sql
CREATE TABLE rides (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  rider_id    BIGINT NOT NULL REFERENCES users(id),
  driver_id   BIGINT     REFERENCES drivers(id),
  state       TEXT   NOT NULL,
  pickup      geography(Point, 4326) NOT NULL,
  dropoff     geography(Point, 4326),
  assigned_at TIMESTAMPTZ,
  -- One driver cannot hold two live rides.
  CONSTRAINT one_live_ride_per_driver EXCLUDE (driver_id WITH =)
    WHERE (state IN ('assigned','in_progress'))
);
```

That exclusion constraint is the database doing what it is good at. The matching service picks the driver; the constraint guarantees that even with two matchers racing, only one assignment survives.

### What they ask next

**"Why not store distance as a column?"** Distance from where? It is a function of two points, and one of them is different on every request.

**"Is Euclidean distance good enough?"** Over a few kilometres, usually, and it is much cheaper than haversine. It breaks near the poles and across the antimeridian, and `lat * lat + lon * lon` without the longitude cosine is wrong everywhere except the equator.

**"How do you handle the 180th meridian?"** Bounding boxes break there, geohashes break there, and PostGIS handles it. If you are hand-rolling, this is the bug you will ship.

**"How often should drivers report position?"** As rarely as the product tolerates. Every update is a write; the useful trick is reporting on movement rather than on a timer, so a parked driver is silent.

### Say this in the interview

*"A normal index cannot do this, because distance is computed from the rider's position and so there is no value in the row to index. A composite index on latitude and longitude sorts by latitude first, so it narrows to a band and then scans it; you are attacking a two-dimensional problem with a one-dimensional structure.*

*"The cheap fix is a bounding box: filter on latitude and longitude ranges, which an index serves, then compute real distance only on what survives. Beyond that, a geohash folds both coordinates into one sortable string so a prefix is a cell, which works in any store but has edge effects you handle by querying neighbouring cells. If geography is central I would use PostGIS with a GiST index, which is a real two-dimensional index and can return results in distance order.*

*"The bigger point is that matching is not a query. Choosing a driver has to account for who will accept, who is already heading that way, and not offering the same driver two rides, and none of that fits in an `ORDER BY`. So live positions go in Redis or in the matching service's memory, because they are worthless in ten seconds and writing them to Postgres is tens of thousands of index updates a second for nothing. The database holds the durable facts, and I would put an exclusion constraint on it so a driver cannot hold two live rides even if two matchers race."*
