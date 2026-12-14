/**
 * System design, as one flowchart.
 *
 * The thing worth knowing before reading this file: about a third of a
 * system design syllabus was already on this site, filed under CS
 * fundamentals. The CN lanes cover proxies, load balancers, CDNs, DNS,
 * TLS, HTTP versions, WebSockets, HTTP caching and idempotency keys. The
 * DBMS lanes cover CAP, eventual consistency, replication, sharding, shard
 * keys and hotspots, isolation levels and crash recovery.
 *
 * So this section does not teach load balancers again. A second page on
 * the same subject is two pages that drift apart, and a reader who has
 * finished CN and is then taught it again has been wasted. The map sends
 * people into those lanes instead, as `prerequisite` nodes drawn
 * differently, because a box that looked like the others would not say it
 * lives in another tab.
 *
 * Those borrowed lanes are deliberately NOT in the tab's own groups. One
 * page has one id, so finishing a CN page anywhere ticks it everywhere,
 * and counting them here as well would open this tab at 40% for somebody
 * who has not read a word of system design. In interview prep that is the
 * dangerous direction to be wrong in: it tells somebody they are ready.
 *
 * Same viewBox width as the other three maps, so a label is the same size
 * whichever tab you are on.
 *
 * ---- Why there are now six rows ----
 *
 * This map held seven nodes in four rows, in three columns. The section
 * has since grown to seventeen pages, and the old geometry could not take
 * them: three columns cannot hold four concepts, and appending nodes to a
 * layout whose wires were placed by hand would have produced exactly the
 * tangle the comments below spend their time avoiding.
 *
 * So the concepts are split across three rows by the question they
 * answer, rather than by how many fit. Shape the load, build with, keep it
 * up. A reader scanning down the left of the map reads those three in
 * order, and each row is a complete thought rather than a shelf.
 */

import React from 'react';
import manifest from '@site/src/data/contentManifest.json';
import useProgress from '@site/src/hooks/useProgress';
import { checkpointsFor, sectionSeconds } from '@site/src/lib/progressStore';
import { formatDuration } from '@site/src/lib/timeTracker';
import RoadmapGraph from '@site/src/components/RoadmapGraph';
import { topicUrlForPage } from '@site/src/lib/topics';

const VIEW_W = 1130;
const VIEW_H = 800;

/** Only this section's own groups. See the note above on the borrowed ones. */
export const SYSTEM_DESIGN_GROUPS = ['sd-essential', 'sd-designs'];

/** The lanes this map sends people into, which live in the CS tab. */
const PREREQUISITES = ['cn-essential', 'cn-additional', 'dbms-additional'];

/**
 * Six rows, 134 apart, which is the spacing the DSA map uses. `x` and `y`
 * are the centre of a node, not its corner.
 *
 *   start      estimation, which every other number comes from
 *   load       what you reach for when there is too much traffic
 *   build      the pieces those are made of
 *   keep       what keeps it up when a piece fails
 *   lanes      the groundwork, over in the CS tab
 *   questions  what an interview actually asks for
 */
const ROW = {
  start: 62,
  load: 196,
  build: 330,
  keep: 464,
  lanes: 598,
  questions: 732,
};

const NODES = [
  // Estimation leads because it is where a system design answer actually
  // starts: the numbers decide which of several designs is being asked
  // for, and everything below is chosen by them.
  {
    id: '1-back-of-the-envelope',
    label: 'Estimation',
    hub: true,
    x: 565, y: ROW.start, w: 165, h: 48,
    accent: '#818cf8',
  },

  // Shaping the load. The three answers to "there is more traffic than
  // there is capacity": serve it from somewhere cheaper, refuse some of
  // it, or do it later.
  {
    id: '2-caching-strategies',
    label: 'Caching',
    x: 230, y: ROW.load, w: 140, h: 44,
    accent: '#2dd4bf',
  },
  {
    id: '3-rate-limiting',
    label: 'Rate Limiting',
    x: 565, y: ROW.load, w: 170, h: 44,
    accent: '#fbbf24',
  },
  {
    id: '4-queues-and-async',
    label: 'Queues & Async',
    x: 900, y: ROW.load, w: 180, h: 44,
    accent: '#fb7185',
  },

  // The pieces those are built from. Each one is reached by asking a
  // question of the row above it: what happens when the cache misses,
  // where does the cache live when there are twenty of them, what is in
  // the queue, and how is any of it found again.
  {
    id: '6-timeouts-retries-backoff',
    label: 'Timeouts & Retries',
    x: 135, y: ROW.build, w: 195, h: 44,
    accent: '#f59e0b',
  },
  {
    id: '5-consistent-hashing',
    label: 'Consistent Hashing',
    x: 432, y: ROW.build, w: 200, h: 44,
    accent: '#34d399',
  },
  {
    id: '9-object-storage-and-media',
    label: 'Object Storage',
    x: 722, y: ROW.build, w: 180, h: 44,
    accent: '#60a5fa',
  },
  {
    id: '10-inverted-indexes-and-search',
    label: 'Search Indexes',
    x: 1002, y: ROW.build, w: 180, h: 44,
    accent: '#c084fc',
  },

  // Keeping it up. Everything in this row is about a piece above it
  // having failed, which is why it sits underneath rather than beside.
  {
    id: '7-circuit-breakers-load-shedding',
    label: 'Circuit Breakers',
    x: 145, y: ROW.keep, w: 180, h: 44,
    accent: '#fb7185',
  },
  {
    id: '11-leader-election-and-locks',
    label: 'Leader Election',
    x: 435, y: ROW.keep, w: 180, h: 44,
    accent: '#818cf8',
  },
  {
    id: '8-availability-and-redundancy',
    label: 'Availability',
    x: 712, y: ROW.keep, w: 155, h: 44,
    accent: '#4ade80',
  },
  {
    id: '12-observability-and-slos',
    label: 'Observability',
    x: 988, y: ROW.keep, w: 175, h: 44,
    accent: '#2dd4bf',
  },

  // The groundwork, in the CS tab. Each one sits under the topic it
  // actually serves rather than being a decorative row: breakers lead
  // into the proxy and load balancer lane, leader election into the HTTP
  // and API lane, and availability into durability and consistency.
  {
    id: 'cn-essential',
    label: 'Networking',
    kind: 'prerequisite',
    x: 230, y: ROW.lanes, w: 160, h: 44,
    accent: '#38bdf8',
    href: '/docs/cn-essential/9-proxy-load-balancer-cdn',
  },
  {
    id: 'cn-additional',
    label: 'Web & APIs',
    kind: 'prerequisite',
    x: 565, y: ROW.lanes, w: 160, h: 44,
    accent: '#a78bfa',
    href: '/docs/cn-additional/5-api-idempotency',
  },
  {
    id: 'dbms-additional',
    label: 'Data at Scale',
    kind: 'prerequisite',
    x: 900, y: ROW.lanes, w: 170, h: 44,
    accent: '#4ade80',
    href: '/docs/dbms-additional/30-cap-theorem-sql-vs-nosql',
  },

  // The questions themselves. The rows above are the vocabulary; this row
  // is what an interview actually asks for, and it is the row the section
  // exists to fill.
  // Each one sits under the lane it draws on, which is what makes every
  // wire in the bottom half a short drop. Left to right this is not their
  // reading order, and it is not meant to be: the sidebar has that, and a
  // map is a picture of what leads to what.
  {
    id: '1-url-shortener',
    label: 'URL Shortener',
    x: 112, y: ROW.questions, w: 175, h: 44,
    accent: '#f472b6',
  },
  {
    id: '4-web-crawler',
    label: 'Web Crawler',
    x: 355, y: ROW.questions, w: 170, h: 44,
    accent: '#f59e0b',
  },
  {
    id: '3-chat-system',
    label: 'Chat',
    x: 572, y: ROW.questions, w: 125, h: 44,
    accent: '#38bdf8',
  },
  {
    id: '5-search-autocomplete',
    label: 'Autocomplete',
    x: 792, y: ROW.questions, w: 175, h: 44,
    accent: '#34d399',
  },
  {
    id: '2-news-feed',
    label: 'News Feed',
    x: 1028, y: ROW.questions, w: 155, h: 44,
    accent: '#c084fc',
  },
].map((node) =>
  // Only a lane opens a list. Every other node here IS one page, a single
  // concept or a single question, so sending it to a list of one would add
  // a click and tell the reader nothing.
  node.kind === 'prerequisite' && node.href
    ? { ...node, href: topicUrlForPage(node.href) }
    :
  node.href
    ? node
    : {
        ...node,
        href: manifest.pages.find((page) => page.id === node.id)?.url || '/',
      }
);

/**
 * Every edge travels exactly one row, so no wire doubles back.
 *
 * Nothing shares a line. Where one node sends several wires they leave
 * from points 55 apart along its bottom edge rather than from one stem,
 * and where two wires reach the same node they land 50 or more apart
 * along its top edge.
 *
 * The horizontal runs never overlap, within any one band. They were
 * checked numerically rather than by eye, because with twenty four edges
 * eye is not good enough. In reading order, band by band:
 *
 *   start -> load   230..510, 565, 620..900
 *   load  -> build  135..175, 285..382, 482..565, 722..845, 955..1002
 *   build -> keep   135..145, 190..375, 432..495, 712..722, 988..1002
 *   keep  -> lanes  145..230, 435..565, 712..860, 940..988
 *   lanes -> quest. 112..175, 285..355, 415..510, 565..572,
 *                   620..792, 840..852, 900..1028
 */
const EDGES = [
  { from: '1-back-of-the-envelope', to: '2-caching-strategies', fromOffset: -55 },
  { from: '1-back-of-the-envelope', to: '3-rate-limiting' },
  { from: '1-back-of-the-envelope', to: '4-queues-and-async', fromOffset: 55 },

  // A cache miss is a call to something slower, and the first question
  // about that call is how long you are willing to wait for it.
  {
    from: '2-caching-strategies',
    to: '6-timeouts-retries-backoff',
    fromOffset: -55,
  },
  // Twenty cache servers is a placement problem before it is a cache
  // problem, and so is the rate limiter's counter.
  {
    from: '2-caching-strategies',
    to: '5-consistent-hashing',
    fromOffset: 55,
    toOffset: -50,
  },
  {
    from: '3-rate-limiting',
    to: '5-consistent-hashing',
    toOffset: 50,
  },
  // What is in the queue is usually a file somebody uploaded, and what
  // comes out of the pipeline has to be findable.
  {
    from: '4-queues-and-async',
    to: '9-object-storage-and-media',
    fromOffset: -55,
  },
  {
    from: '4-queues-and-async',
    to: '10-inverted-indexes-and-search',
    fromOffset: 55,
  },

  // Retrying a dependency that is down is the thing a breaker exists to
  // stop, and a lease is a timeout wearing a different name: the leader
  // election page is mostly about a pause outlasting one.
  { from: '6-timeouts-retries-backoff', to: '7-circuit-breakers-load-shedding' },
  {
    from: '6-timeouts-retries-backoff',
    to: '11-leader-election-and-locks',
    fromOffset: 55,
    toOffset: -60,
  },
  {
    from: '5-consistent-hashing',
    to: '11-leader-election-and-locks',
    toOffset: 60,
  },
  // Durability and availability are different promises, and the storage
  // page is where the difference is drawn.
  { from: '9-object-storage-and-media', to: '8-availability-and-redundancy' },
  { from: '10-inverted-indexes-and-search', to: '12-observability-and-slos' },

  { from: '7-circuit-breakers-load-shedding', to: 'cn-essential' },
  { from: '11-leader-election-and-locks', to: 'cn-additional' },
  {
    from: '8-availability-and-redundancy',
    to: 'dbms-additional',
    toOffset: -40,
  },
  {
    from: '12-observability-and-slos',
    to: 'dbms-additional',
    toOffset: 40,
  },

  // One parent each for the questions, and the one that is actually load
  // bearing. The shortener is a caching and CDN problem wearing a
  // redirect, the crawler is DNS and HTTP before it is anything else,
  // chat needs the connection itself understood, and the feed is fan-out
  // at a scale that is a sharding question.
  { from: 'cn-essential', to: '1-url-shortener', fromOffset: -55 },
  { from: 'cn-essential', to: '4-web-crawler', fromOffset: 55 },
  { from: 'cn-additional', to: '3-chat-system' },
  { from: 'cn-additional', to: '5-search-autocomplete', fromOffset: 55 },
  { from: 'dbms-additional', to: '2-news-feed' },

  // Two more that the pages themselves claim.
  //
  // The crawler spends its first request on robots.txt and its cheapest
  // recrawls on conditional requests, both of which are the Web and APIs
  // lane rather than the networking one.
  //
  // Autocomplete shards by prefix range and argues about why, which is
  // the data at scale lane.
  {
    from: 'cn-additional',
    to: '4-web-crawler',
    fromOffset: -55,
    toOffset: 60,
  },
  {
    from: 'dbms-additional',
    to: '5-search-autocomplete',
    fromOffset: -60,
    toOffset: 60,
  },
];

export default function SystemDesignRoadmap() {
  const { store } = useProgress();

  const doneByGroup = React.useMemo(() => {
    const done = store && store.completed ? store.completed : {};
    const out = {};
    for (const page of manifest.pages) {
      if (done[page.id]) out[page.group] = (out[page.group] || 0) + 1;
    }
    return out;
  }, [store]);

  const progressFor = (nodeId) => {
    // A borrowed lane reports its whole group, which is the honest number
    // for it: the node stands for the lane, not for one page.
    const group = manifest.groups[nodeId];
    if (group) {
      return {
        done: Math.min(doneByGroup[nodeId] || 0, group.pages),
        total: group.pages,
      };
    }

    const page = manifest.pages.find((entry) => entry.id === nodeId);
    if (!page) return { done: 0, total: 0 };

    // A question is long enough to carry checkpoints, so its bar shows
    // where you are inside it rather than only whether you finished it.
    // The concept pages have none and are simply done or not.
    const marks = page.checkpoints ? page.checkpoints.length : 0;
    if (marks) {
      const ticked = Object.keys(checkpointsFor(store, nodeId)).length;
      return { done: Math.min(ticked, marks), total: marks, unit: 'checkpoint' };
    }
    return { done: store?.completed?.[nodeId] ? 1 : 0, total: 1 };
  };

  // Only this section's reading time. The CN and DBMS lanes report their
  // own in the tab they belong to, and counting them twice would make the
  // site's hours add up to more than anybody has spent.
  const seconds = sectionSeconds(store, SYSTEM_DESIGN_GROUPS);
  const readingTime = seconds ? formatDuration(seconds) : null;

  return (
    <RoadmapGraph
      nodes={NODES}
      edges={EDGES}
      width={VIEW_W}
      height={VIEW_H}
      progressFor={progressFor}
      meta={readingTime}
      idPrefix="csf-sd"
      title="System design"
      label="System design topics, and the networking and data lanes they build on"
    />
  );
}

export { PREREQUISITES };
