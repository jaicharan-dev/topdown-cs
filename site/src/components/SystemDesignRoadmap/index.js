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
 */

import React from 'react';
import manifest from '@site/src/data/contentManifest.json';
import useProgress from '@site/src/hooks/useProgress';
import { checkpointsFor, sectionSeconds } from '@site/src/lib/progressStore';
import { formatDuration } from '@site/src/lib/timeTracker';
import RoadmapGraph from '@site/src/components/RoadmapGraph';
import { topicUrlForPage } from '@site/src/lib/topics';

const VIEW_W = 1130;
const VIEW_H = 550;

/** Only this section's own groups. See the note above on the borrowed ones. */
export const SYSTEM_DESIGN_GROUPS = ['sd-essential', 'sd-designs'];

/** The lanes this map sends people into, which live in the CS tab. */
const PREREQUISITES = ['cn-essential', 'cn-additional', 'dbms-additional'];

const ROW = { start: 56, build: 186, deeper: 316, questions: 446 };

const NODES = [
  // Estimation leads because it is where a system design answer actually
  // starts: the numbers decide which of several designs is being asked
  // for, and everything below is chosen by them.
  {
    id: '1-back-of-the-envelope',
    label: 'Estimation',
    hub: true,
    x: 565, y: ROW.start, w: 165, h: 48,
    accent: '#8a90dd',
  },

  {
    id: '2-caching-strategies',
    label: 'Caching',
    x: 230, y: ROW.build, w: 140, h: 44,
    accent: '#49b8a4',
  },
  {
    id: '3-rate-limiting',
    label: 'Rate Limiting',
    x: 565, y: ROW.build, w: 170, h: 44,
    accent: '#d9a441',
  },
  {
    id: '4-queues-and-async',
    label: 'Queues & Async',
    x: 900, y: ROW.build, w: 180, h: 44,
    accent: '#dd8192',
  },

  // The groundwork, in the CS tab. Each one sits under the topic it
  // actually serves rather than being a decorative row: caching leads into
  // CDNs and proxies, rate limiting into the HTTP and API lane, and
  // asynchronous work into the durability and consistency lane.
  {
    id: 'cn-essential',
    label: 'Networking',
    kind: 'prerequisite',
    x: 230, y: ROW.deeper, w: 160, h: 44,
    accent: '#5aa9d6',
    href: '/docs/cn-essential/9-proxy-load-balancer-cdn',
  },
  {
    id: 'cn-additional',
    label: 'Web & APIs',
    kind: 'prerequisite',
    x: 565, y: ROW.deeper, w: 160, h: 44,
    accent: '#9b8ad6',
    href: '/docs/cn-additional/5-api-idempotency',
  },
  {
    id: 'dbms-additional',
    label: 'Data at Scale',
    kind: 'prerequisite',
    x: 900, y: ROW.deeper, w: 170, h: 44,
    accent: '#5bb98a',
    href: '/docs/dbms-additional/30-cap-theorem-sql-vs-nosql',
  },
  // The questions themselves. The concepts above are the vocabulary; this
  // row is what an interview actually asks for, and it is the row the
  // section exists to fill.
  // Each one sits directly under the lane it draws on, which is what makes
  // every wire in the bottom half a straight drop. Left to right this is
  // not their reading order, and it is not meant to be: the sidebar has
  // that, and a map is a picture of what leads to what.
  {
    id: '1-url-shortener',
    label: 'URL Shortener',
    x: 230, y: ROW.questions, w: 175, h: 44,
    accent: '#d183a8',
  },
  {
    id: '3-chat-system',
    label: 'Chat',
    x: 565, y: ROW.questions, w: 125, h: 44,
    accent: '#5aa9d6',
  },
  {
    id: '2-news-feed',
    label: 'News Feed',
    x: 900, y: ROW.questions, w: 155, h: 44,
    accent: '#ad87d9',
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
 * Nothing shares a line. Estimation's three leave from three points
 * fifty-five apart along its bottom edge rather than from one stem, and
 * where two wires reach the same question they land forty-five or more
 * apart along its top edge.
 *
 * The horizontal runs never overlap even where they share a lane:
 * estimation's cover 230 to 510 and 620 to 900, and the two in the lower
 * half cover 290 to 510 and 610 to 840.
 */
const EDGES = [
  {
    from: '1-back-of-the-envelope',
    to: '2-caching-strategies',
    fromOffset: -55,
  },
  { from: '1-back-of-the-envelope', to: '3-rate-limiting' },
  { from: '1-back-of-the-envelope', to: '4-queues-and-async', fromOffset: 55 },

  { from: '2-caching-strategies', to: 'cn-essential' },
  { from: '3-rate-limiting', to: 'cn-additional' },
  { from: '4-queues-and-async', to: 'dbms-additional' },

  // One parent each, and the one that is actually load bearing. The
  // shortener is a caching and CDN problem wearing a redirect, chat needs
  // the connection itself understood, and the feed is fan-out at a scale
  // that is a sharding question.
  { from: 'cn-essential', to: '1-url-shortener' },
  { from: 'cn-additional', to: '3-chat-system' },
  { from: 'dbms-additional', to: '2-news-feed' },

  // Two more that the pages themselves claim.
  //
  // The shortener's central decision is which redirect status code to
  // send, and the cost of answering 302 is paid in HTTP caching, which is
  // the Web and APIs lane rather than the networking one.
  //
  // Chat's store is chosen by one access pattern, a range scan over a
  // conversation, and sizing and partitioning that is the data at scale
  // lane. It also leans on idempotency keys, which live in the same lane
  // it already takes.
  {
    from: 'cn-additional',
    to: '1-url-shortener',
    fromOffset: -55,
    toOffset: 60,
  },
  {
    from: 'dbms-additional',
    to: '3-chat-system',
    fromOffset: -60,
    toOffset: 45,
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
