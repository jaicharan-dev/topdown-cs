/**
 * The schema design questions, as one flowchart.
 *
 * These were a lane at the bottom of the CS map, under DBMS, which read as
 * "a bit more DBMS when you have time". They are the longest pages on the
 * site by a wide margin: fifty thousand words across six questions, where
 * the whole of DSA is a hundred and twenty-six thousand across a hundred
 * and sixty-nine. A lane of one box was the wrong shape for that.
 *
 * Each case study's bar is its checkpoints, so the map shows where
 * somebody is INSIDE a question rather than only whether they have
 * finished one. On pages this long that is the difference between a
 * progress bar and a progress bar worth looking at.
 *
 * The edges between case studies are the order the pages themselves
 * claim. The wallet says it is "the first and shortest ... deliberately
 * the foundation for the rest", and every later page links back to the
 * ones above it: stock trading references Splitwise, food delivery and
 * ride hailing; e-commerce references all four. Nothing there was
 * invented to make the picture tidier.
 *
 * ---- The theory, out to the sides ----
 *
 * Counting what the six case studies derive from scratch: reservations in
 * all six, ledgers in five, idempotency in four, surrogate keys in four,
 * state machines in three. None of those had a page anywhere on the site,
 * so each case study taught them again from nothing.
 *
 * Five collections fix that, hung beside the case study that needs them
 * most. Eight of the twenty-six pages are new; the other eighteen were
 * already written in DBMS and are referenced rather than copied, because
 * progress is keyed by page id and a copy would be a second id that never
 * ticks when the original does. See COLLECTIONS in the manifest script.
 *
 * They replace the two dashed DBMS lane boxes that used to sit at the
 * top. Those pointed at thirty-five pages, of which maybe half are
 * relevant here, and said only "read all of this first". The collections
 * point at the eighteen that matter, grouped by the question they answer,
 * and sit beside the point of use rather than in front of it.
 *
 * ---- Geometry ----
 *
 * Six rows at a pitch of 110, alternating: theory, questions, theory,
 * questions. Theory always sits above the case study it serves, in the
 * gap between two question rows, and every wire leaves a bottom edge and
 * lands on a top edge, like the rest of the site.
 *
 * It was built sideways first, with theory level with its case study and
 * joined by a horizontal `side` edge. That reads fine on the SQL map,
 * where the spine is one column and the sides are empty. Here the middle
 * row carries three siblings across the full width, so there was nowhere
 * for the theory to go but the far edges, and the map came out a wide
 * strip with boxes stranded at both ends.
 *
 * Giving theory its own rows frees the horizontal space instead of
 * fighting for it, and the vertical gap a top-to-bottom wire needs is
 * the same gap that makes the map readable.
 *
 * ---- What the lane offsets are doing ----
 *
 * The wallet's three wires have to cross the theory row below it. Left
 * alone they would run horizontally at the midpoint, which is exactly
 * where the theory boxes sit, so `laneOffset: -60` lifts that run to
 * just under the wallet. What crosses the theory row is then three
 * verticals at x 350, 565 and 780, and the theory boxes are placed to
 * clear those by 35 either side.
 *
 * The same trick runs again a row lower, where Food Delivery's two wires
 * would otherwise lie across the Reads and Scale row.
 *
 * Splitwise and Ride Hailing each take two wires on their top edge, one
 * from the wallet and one from their theory box. They arrive 70 apart,
 * and the theory wire takes the side its box is on so the two never
 * cross on the way in. E-Commerce takes three, evenly spaced at 730,
 * 780 and 830, in the left-to-right order their sources sit in, so none
 * of them crosses another coming in. Ride Hailing, in the middle, stays
 * a straight drop.
 *
 * Nothing crosses anywhere on this map.
 */

import React from 'react';
import manifest from '@site/src/data/contentManifest.json';
import useProgress from '@site/src/hooks/useProgress';
import { checkpointsFor, sectionSeconds } from '@site/src/lib/progressStore';
import { formatDuration } from '@site/src/lib/timeTracker';
import RoadmapGraph from '@site/src/components/RoadmapGraph';
import { topicUrl } from '@site/src/lib/topics';

const VIEW_W = 1130;
const VIEW_H = 668;

export const DB_DESIGN_GROUPS = ['database-design'];

/**
 * The theory collections, so the homepage tab counts their pages too.
 * Eighteen of them also belong to CS Fundamentals and are counted there
 * as well, deliberately: each tab answers how much of this subject you
 * have done, and one page can honestly be part of two. The site total is
 * unaffected, because summarise() walks the pages once.
 */
export const DB_DESIGN_COLLECTIONS = [
  'db-theory/1-modelling-the-schema',
  'db-theory/2-money-and-ledgers',
  'db-theory/3-state-and-workflow',
  'db-theory/4-contention-and-locking',
  'db-theory/5-reads-and-scale',
];

const ROW = {
  groundwork: 62,   // theory: what the wallet rests on
  foundation: 172,  // Digital Wallet
  patterns: 282,    // theory: what the three siblings rest on
  build: 392,       // Splitwise, Food Delivery, Ride Hailing
  scale: 502,       // theory: what e-commerce rests on
  deeper: 612,      // Stock Trading, E-Commerce
};

/**
 * Case study ids are page ids, which is what lets the checkpoint lookup
 * work with no translation table. Theory ids are collection keys.
 */
const QUESTIONS = [
  {
    id: '1-wallet-payment-system',
    label: 'Digital Wallet',
    x: 565, y: ROW.foundation, w: 185, h: 48,
    accent: '#38bdf8',
  },

  {
    id: '4-expense-splitting-splitwise',
    label: 'Splitwise',
    x: 350, y: ROW.build, w: 150, h: 44,
    accent: '#a78bfa',
  },
  {
    id: '5-food-delivery-swiggy-zomato',
    label: 'Food Delivery',
    x: 565, y: ROW.build, w: 170, h: 44,
    accent: '#fb923c',
  },
  {
    id: '6-cab-booking-uber-ola',
    label: 'Ride Hailing',
    x: 780, y: ROW.build, w: 165, h: 44,
    accent: '#4ade80',
  },

  {
    id: '7-stock-trading-zerodha-groww',
    label: 'Stock Trading',
    x: 350, y: ROW.deeper, w: 170, h: 44,
    accent: '#facc15',
  },
  {
    id: '8-ecommerce-amazon-flipkart',
    label: 'E-Commerce',
    x: 780, y: ROW.deeper, w: 160, h: 44,
    accent: '#fb7185',
  },
];

/**
 * Theory, level with the case study it serves.
 *
 * `kind: 'prerequisite'` is the renderer's style for supporting material
 * rather than the main line, which is what these are, and eighteen of the
 * pages behind them do live in another tab.
 *
 * Money beside the wallet because the wallet is the ledger page. State
 * beside ride hailing because that and food delivery are the state
 * machines. Reads beside e-commerce because that is where search,
 * sharding and the Buy Box turn up.
 */
const THEORY = [
  // Above the wallet, converging on its top edge from either side.
  {
    id: 'db-theory/1-modelling-the-schema',
    label: 'Schema Modelling',
    kind: 'prerequisite',
    x: 420, y: ROW.groundwork, w: 200, h: 42,
    accent: '#94a3b8',
    feeds: '1-wallet-payment-system',
    toOffset: -45,
  },
  {
    id: 'db-theory/2-money-and-ledgers',
    label: 'Money & Ledgers',
    kind: 'prerequisite',
    x: 710, y: ROW.groundwork, w: 200, h: 42,
    accent: '#94a3b8',
    feeds: '1-wallet-payment-system',
    toOffset: 45,
  },

  // In the gap the wallet's three wires pass through. Placed to clear
  // those verticals by 35 on each side, and each lands on the side of
  // its target that it approaches from.
  {
    id: 'db-theory/4-contention-and-locking',
    label: 'Contention & Locking',
    kind: 'prerequisite',
    x: 215, y: ROW.patterns, w: 200, h: 42,
    accent: '#94a3b8',
    feeds: '4-expense-splitting-splitwise',
    toOffset: -40,
  },
  {
    id: 'db-theory/3-state-and-workflow',
    label: 'State & Workflow',
    kind: 'prerequisite',
    x: 910, y: ROW.patterns, w: 190, h: 42,
    accent: '#94a3b8',
    feeds: '6-cab-booking-uber-ola',
    toOffset: 40,
  },

  // Out to the right, on the same centre line as State & Workflow two
  // rows up. It sat at 565 first, which is clear of the wires crossing
  // that gap but reads as if it were on the spine, and it put a box in
  // the middle of the one row that has nothing else on it.
  {
    id: 'db-theory/5-reads-and-scale',
    label: 'Reads & Scale',
    kind: 'prerequisite',
    x: 910, y: ROW.scale, w: 190, h: 42,
    accent: '#94a3b8',
    feeds: '8-ecommerce-amazon-flipkart',
    toOffset: 50,
  },
];

const NODES = [...QUESTIONS, ...THEORY].map((node) =>
  node.kind === 'prerequisite'
    ? { ...node, href: topicUrl(node.id) || '/' }
    : {
        ...node,
        href: manifest.pages.find((page) => page.id === node.id)?.url || '/',
      }
);

/**
 * Every case study edge travels exactly one row, so no wire doubles back.
 *
 * Nothing shares a line with anything else. The three wires out of the
 * wallet leave from three points sixty apart along its bottom edge rather
 * than from one, and the two out of food delivery leave fifty apart, so
 * each connection is its own line end to end instead of a stem that
 * splits. The DSA map lets a hub's wires share a stem; this one is small
 * enough that separate reads better than a trunk.
 *
 * Arrivals are spread the same way. Two wires reach Stock Trading and two
 * reach E-Commerce, so each pair lands forty-five apart along the top
 * edge rather than on the same pixel.
 *
 * Theory wires are horizontal and the case study wires are vertical, so
 * the two sets never meet.
 */
const EDGES = [
  // The wallet's three. laneOffset lifts the shared horizontal run clear
  // of the theory row below, so only the verticals cross it. Splitwise
  // and Ride Hailing arrive off centre to leave room for their theory
  // wire on the other side.
  {
    from: '1-wallet-payment-system',
    to: '4-expense-splitting-splitwise',
    fromOffset: -60,
    toOffset: 30,
    laneOffset: -60,
  },
  {
    from: '1-wallet-payment-system',
    to: '5-food-delivery-swiggy-zomato',
    laneOffset: -60,
  },
  {
    from: '1-wallet-payment-system',
    to: '6-cab-booking-uber-ola',
    fromOffset: 60,
    toOffset: -30,
    laneOffset: -60,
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
    laneOffset: -55,
  },
  {
    from: '5-food-delivery-swiggy-zomato',
    to: '8-ecommerce-amazon-flipkart',
    fromOffset: 50,
    toOffset: -50,
    laneOffset: -55,
  },

  // Theory. Ordinary wires now: out of a bottom edge, into a top edge.
  // All five point the same way, down into the case study they serve.
  ...THEORY.map((node) => ({
    from: node.id,
    to: node.feeds,
    toOffset: node.toOffset,
  })),
];

/** How many checkpoints each question declares, read once at module load. */
const TOTALS = Object.fromEntries(
  QUESTIONS.map((node) => [
    node.id,
    manifest.pages.find((page) => page.id === node.id)?.checkpoints?.length || 0,
  ])
);

/**
 * And what each is worth, which is not the same number. A checkpoint
 * counts for its page's difficulty, so the wallet's five checkpoints are
 * ten points and e-commerce's five are fifteen.
 */
const POINTS = Object.fromEntries(
  QUESTIONS.map((node) => [
    node.id,
    manifest.pages.find((page) => page.id === node.id)?.points || 0,
  ])
);

export default function DbDesignRoadmap() {
  const { store } = useProgress();

  const progressFor = (nodeId) => {
    // A theory node counts its member pages, which are spread across this
    // group and two DBMS blocks, so it has to go by id.
    const collection = manifest.collections[nodeId];
    if (collection) {
      return {
        done: collection.members.filter((id) => store?.completed?.[id]).length,
        total: collection.pages,
        points: collection.points,
      };
    }

    const total = TOTALS[nodeId] || 0;
    if (!total) return { done: 0, total: 0 };
    const ticked = Object.keys(checkpointsFor(store, nodeId)).length;
    return {
      done: Math.min(ticked, total),
      total,
      unit: 'checkpoint',
      points: POINTS[nodeId] || 0,
    };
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
      label="Database design questions, and the theory each one rests on"
    />
  );
}
