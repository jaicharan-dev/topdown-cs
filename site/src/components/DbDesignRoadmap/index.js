/**
 * The schema design questions, as one flowchart.
 *
 * These were a lane at the bottom of the CS map, under DBMS, which read as
 * "a bit more DBMS when you have time". They are the longest pages on the
 * site by a wide margin: fifty thousand words across six questions, where
 * the whole of DSA is a hundred and twenty-six thousand across a hundred
 * and sixty-nine. A lane of one box was the wrong shape for that.
 *
 * Each node is one question and its bar is that question's checkpoints, so
 * the map shows where somebody is INSIDE a question rather than only
 * whether they have finished one. On pages this long that is the whole
 * difference between a progress bar and a progress bar worth looking at.
 *
 * The edges are the order the pages themselves claim. The wallet says it is
 * "the first and shortest ... deliberately the foundation for the rest",
 * and every later page links back to the ones above it: stock trading
 * references Splitwise, food delivery and ride hailing; e-commerce
 * references all four. Nothing here was invented to make the picture
 * tidier.
 *
 * Same viewBox width as the other two maps, so a label is the same size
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

export const DB_DESIGN_GROUPS = ['database-design'];

const ROW = { groundwork: 56, foundation: 186, build: 316, deeper: 446 };

/**
 * Node ids are page ids, which is what lets the checkpoint lookup work with
 * no translation table. The hrefs are derived from the same ids below.
 */
const NODES = [
  // The groundwork, in the CS tab, drawn dashed because it belongs to
  // another section. Both are load bearing rather than nice to have: every
  // page here writes create table with primary keys, unique constraints
  // and indexes and reasons about transactions, which is DBMS Essential,
  // and the wallet page alone links out to crash recovery and isolation
  // levels six times between them.
  //
  // Deliberately NOT counted in this tab's total, for the same reason as
  // the system design map: one page has one id, so reading a DBMS page
  // anywhere ticks it everywhere, and counting them here would open DB
  // Design at a third complete for somebody who has not read a word of it.
  {
    id: 'dbms-essential',
    label: 'DBMS Essential',
    kind: 'prerequisite',
    x: 390, y: ROW.groundwork, w: 175, h: 44,
    accent: '#5bb98a',
    href: '/docs/dbms-essential/1-what-is-a-transaction',
  },
  {
    id: 'dbms-additional',
    label: 'DBMS Additional',
    kind: 'prerequisite',
    x: 740, y: ROW.groundwork, w: 185, h: 44,
    accent: '#dd8192',
    href: '/docs/dbms-additional/35-crash-recovery-and-idempotency',
  },

  {
    id: '1-wallet-payment-system',
    label: 'Digital Wallet',
    hub: true,
    x: 565, y: ROW.foundation, w: 185, h: 48,
    accent: '#5aa9d6',
  },

  {
    id: '4-expense-splitting-splitwise',
    label: 'Splitwise',
    x: 230, y: ROW.build, w: 150, h: 44,
    accent: '#9b8ad6',
  },
  {
    id: '5-food-delivery-swiggy-zomato',
    label: 'Food Delivery',
    x: 565, y: ROW.build, w: 170, h: 44,
    accent: '#d99461',
  },
  {
    id: '6-cab-booking-uber-ola',
    label: 'Ride Hailing',
    x: 900, y: ROW.build, w: 165, h: 44,
    accent: '#5bb98a',
  },

  {
    id: '7-stock-trading-zerodha-groww',
    label: 'Stock Trading',
    x: 230, y: ROW.deeper, w: 170, h: 44,
    accent: '#cbb14e',
  },
  {
    id: '8-ecommerce-amazon-flipkart',
    label: 'E-Commerce',
    x: 900, y: ROW.deeper, w: 160, h: 44,
    accent: '#dd8192',
  },
].map((node) =>
  // Only a lane opens a list. The six questions are one page each, so a
  // list of one would be a click that said nothing.
  node.kind === 'prerequisite' && node.href
    ? { ...node, href: topicUrlForPage(node.href) }
    :
  // A lane carries its own href, because there is no page whose id is
  // "dbms-essential" and deriving one would quietly send it to the
  // homepage.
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
 * Nothing here shares a line with anything else. The three wires out of
 * the wallet leave from three points sixty apart along its bottom edge
 * rather than from one, and the two out of food delivery leave fifty
 * apart, so each connection is its own line from end to end instead of a
 * stem that splits. The DSA map lets a hub's wires share a stem; this one
 * is small enough that separate reads better than a trunk.
 *
 * Arrivals are spread the same way. Two wires reach Stock Trading and two
 * reach E-Commerce, so each pair lands forty-five apart along the top
 * edge rather than on the same pixel.
 *
 * The horizontal runs never overlap even where they share a lane: the
 * wallet's two diagonals cover 230 to 505 and 625 to 900, and food
 * delivery's cover 275 to 515 and 615 to 855, so there is clear air
 * between each pair.
 */
const EDGES = [
  // Both lanes land on the wallet, ninety apart along its top edge.
  { from: 'dbms-essential', to: '1-wallet-payment-system', toOffset: -45 },
  { from: 'dbms-additional', to: '1-wallet-payment-system', toOffset: 45 },

  {
    from: '1-wallet-payment-system',
    to: '4-expense-splitting-splitwise',
    fromOffset: -60,
  },
  { from: '1-wallet-payment-system', to: '5-food-delivery-swiggy-zomato' },
  {
    from: '1-wallet-payment-system',
    to: '6-cab-booking-uber-ola',
    fromOffset: 60,
  },

  // Straight drops: each of these sits directly under its parent.
  { from: '4-expense-splitting-splitwise', to: '7-stock-trading-zerodha-groww' },
  { from: '6-cab-booking-uber-ola', to: '8-ecommerce-amazon-flipkart' },

  // Food delivery feeds both of the hardest two. Its receipt that outlives
  // the menu is e-commerce's order that outlives the listing, and its
  // state machine as data is what both of them are built on.
  {
    from: '5-food-delivery-swiggy-zomato',
    to: '7-stock-trading-zerodha-groww',
    fromOffset: -50,
    toOffset: 45,
  },
  {
    from: '5-food-delivery-swiggy-zomato',
    to: '8-ecommerce-amazon-flipkart',
    fromOffset: 50,
    toOffset: -45,
  },
];

/** How many checkpoints each question declares, read once at module load. */
const TOTALS = Object.fromEntries(
  NODES.map((node) => [
    node.id,
    manifest.pages.find((page) => page.id === node.id)?.checkpoints?.length || 0,
  ])
);

export default function DbDesignRoadmap() {
  const { store } = useProgress();

  const progressFor = (nodeId) => {
    // A borrowed lane reports its whole group, which is the honest number
    // for it: the node stands for the lane, not for one page.
    const group = manifest.groups[nodeId];
    if (group) {
      const done = manifest.pages.filter(
        (page) => page.group === nodeId && store?.completed?.[page.id]
      ).length;
      return { done: Math.min(done, group.pages), total: group.pages };
    }

    const total = TOTALS[nodeId] || 0;
    if (!total) return { done: 0, total: 0 };
    const ticked = Object.keys(checkpointsFor(store, nodeId)).length;
    return { done: Math.min(ticked, total), total, unit: 'checkpoint' };
  };

  // Only shown once there is some: "0m" beside a heading is a reproach,
  // not a statistic.
  const seconds = sectionSeconds(store, DB_DESIGN_GROUPS);
  const readingTime = seconds ? formatDuration(seconds) : null;

  return (
    <RoadmapGraph
      nodes={NODES}
      edges={EDGES}
      width={VIEW_W}
      height={VIEW_H}
      progressFor={progressFor}
      meta={readingTime}
      segmented
      idPrefix="csf-dbd"
      title="Schema design"
      label="Database design questions, and the order they build on each other"
    />
  );
}
