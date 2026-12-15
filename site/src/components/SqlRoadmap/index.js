/**
 * The SQL section, as one flowchart.
 *
 * Two tracks, drawn as two columns.
 *
 * Down the middle, the questions: LeetCode's SQL 50, one node per section
 * of the study plan. Out to the sides, the theory, one node per collection,
 * each sitting half a row above the section of questions it serves and
 * wired into it.
 *
 * ---- Why the theory is sideways rather than first ----
 *
 * It began as a single SQL Essentials node above Select, and that was
 * wrong. Window frames and sargability are not things you need before
 * writing your first SELECT, and a box at the top of a map reads as a gate
 * whether or not it is one. Putting the theory first told the reader to
 * work through nineteen thousand words before the easiest question on the
 * site.
 *
 * Divided by the question it answers and hung beside the point of use, it
 * says something truer: here is what these questions are about, read it
 * when you want it. Query Mechanics sits by Select, window frames sit by
 * the section where the window functions finally turn up.
 *
 * ---- Why a node can be a collection ----
 *
 * Ten of these theory pages live in DBMS Essential and DBMS Additional,
 * because a DBMS reader needs them too. They are not copied here. Progress
 * is keyed by page id, so one page listed in two places and read in either
 * counts in both, and copying would produce a second id and break exactly
 * that. A collection is a label and a list of page ids; the files never
 * move. See COLLECTIONS in scripts/generate-content-manifest.js.
 *
 * ---- Geometry ----
 *
 * Three columns. Questions down the spine at 565, theory out at 175 and
 * 950, and a theory node sits on the SAME row as the questions it serves,
 * joined by a straight horizontal line.
 *
 * It was drawn the other way first, with each theory node half a row up
 * and an ordinary downward wire into the spine. That looked cramped, and
 * the reason is in the connector: the default geometry lays its
 * horizontal run halfway between the source's bottom and the target's
 * top, which here was about twenty pixels apart while the wire travelled
 * four hundred sideways. The corner radii clamp to whatever vertical
 * space is left, so they collapsed to nothing and every wire came out a
 * flat staple pinned against the row above.
 *
 * Level with its target, a sideways wire is one straight horizontal line
 * and the problem disappears, so the renderer learned `side` edges. The
 * row pitch went 134 to 156 at the same time, which is breathing room
 * rather than a fix.
 *
 * The margins are 36 above and 30 below, which is what the other four
 * maps use. They were briefly 77 and 78, from reading "balanced" as
 * "equal" without checking what the rest of the site does, and the cost
 * was 89 units of nothing at a point where this is already the tallest
 * map here. Every map also arrives at 0.8 zoom anchored at its top edge,
 * so a fifth of its height is empty below the drawing before any margin
 * is added; generous margins are more expensive here than they look.
 *
 * The split row is the tight one, four nodes across: theory at both ends,
 * and its two question nodes pulled in to 440 and 700. That leaves 40
 * clear on the left, 60 in the middle and 60 on the right.
 *
 * Nothing crosses. The spine's wires run vertically in the bands between
 * rows; the theory wires run horizontally along the rows themselves.
 */

import React from 'react';
import manifest from '@site/src/data/contentManifest.json';
import useProgress from '@site/src/hooks/useProgress';
import { sectionSeconds } from '@site/src/lib/progressStore';
import { formatDuration } from '@site/src/lib/timeTracker';
import RoadmapGraph from '@site/src/components/RoadmapGraph';
import { topicUrl } from '@site/src/lib/topics';

const VIEW_W = 1130;
const VIEW_H = 891;

export const SQL_GROUPS = ['sql'];

/**
 * The theory collections this map draws, so the homepage tab can count
 * their pages too. A reader working the SQL side of DBMS from this tab
 * should see it in the tab's own total.
 */
export const SQL_COLLECTIONS = [
  'sql-theory/1-query-mechanics',
  'sql-theory/2-nulls-and-duplicates',
  'sql-theory/3-shaping-results',
  'sql-theory/4-text-and-dates',
  'sql-theory/5-window-functions',
  'sql-theory/6-subquery-forms',
  'sql-theory/7-query-performance',
];

/** Six rows, 156 apart. Theory shares a row with its questions. */
const ROW = {
  entry: 59,
  joins: 215,
  aggregates: 371,
  grouping: 527,
  split: 683,
  strings: 839,
};

const COL = { left: 175, spine: 565, right: 950 };

const QUESTIONS = [
  {
    id: 'sql/1-select',
    label: 'Select',
    x: COL.spine, y: ROW.entry, w: 155, h: 46,
    accent: '#60a5fa',
  },
  {
    id: 'sql/2-basic-joins',
    label: 'Basic Joins',
    x: COL.spine, y: ROW.joins, w: 175, h: 44,
    accent: '#34d399',
  },
  {
    id: 'sql/3-aggregate-functions',
    label: 'Aggregate Functions',
    x: COL.spine, y: ROW.aggregates, w: 225, h: 44,
    accent: '#fb923c',
  },
  {
    id: 'sql/4-sorting-and-grouping',
    label: 'Sorting & Grouping',
    x: COL.spine, y: ROW.grouping, w: 210, h: 44,
    accent: '#a78bfa',
  },

  // The spine splits. Neither of these two depends on the other. Pulled in
  // from 380 and 760 to make room for the theory columns on this row.
  {
    id: 'sql/5-advanced-select-and-joins',
    label: 'Advanced Select & Joins',
    x: 440, y: ROW.split, w: 235, h: 44,
    accent: '#38bdf8',
  },
  {
    id: 'sql/6-subqueries',
    label: 'Subqueries',
    x: 700, y: ROW.split, w: 165, h: 44,
    accent: '#f43f5e',
  },

  // And rejoins.
  {
    id: 'sql/7-string-functions',
    label: 'String Functions',
    x: COL.spine, y: ROW.strings, w: 200, h: 44,
    accent: '#facc15',
  },
];

/**
 * Theory, level with the questions it explains and alternating sides so
 * no two consecutive wires come from the same direction.
 *
 * `kind: 'prerequisite'` is the renderer's existing style for supporting
 * material rather than the main line, which is what these are, and ten of
 * the pages behind them genuinely do live in another tab.
 */
const THEORY = [
  {
    id: 'sql-theory/1-query-mechanics',
    label: 'Query Mechanics',
    kind: 'prerequisite',
    x: COL.left, y: ROW.entry, w: 210, h: 44,
    accent: '#94a3b8',
    feeds: 'sql/1-select',
  },
  {
    id: 'sql-theory/2-nulls-and-duplicates',
    label: 'NULL & Duplicates',
    kind: 'prerequisite',
    x: COL.right, y: ROW.joins, w: 215, h: 44,
    accent: '#94a3b8',
    feeds: 'sql/2-basic-joins',
  },
  {
    id: 'sql-theory/3-shaping-results',
    label: 'Shaping Results',
    kind: 'prerequisite',
    x: COL.left, y: ROW.aggregates, w: 205, h: 44,
    accent: '#94a3b8',
    feeds: 'sql/3-aggregate-functions',
  },
  {
    id: 'sql-theory/4-text-and-dates',
    label: 'Text & Dates',
    kind: 'prerequisite',
    x: COL.right, y: ROW.grouping, w: 180, h: 44,
    accent: '#94a3b8',
    feeds: 'sql/4-sorting-and-grouping',
  },
  {
    id: 'sql-theory/5-window-functions',
    label: 'Window Functions',
    kind: 'prerequisite',
    x: COL.left, y: ROW.split, w: 215, h: 44,
    accent: '#94a3b8',
    feeds: 'sql/5-advanced-select-and-joins',
  },
  {
    id: 'sql-theory/6-subquery-forms',
    label: 'Subquery Forms',
    kind: 'prerequisite',
    x: COL.right, y: ROW.split, w: 200, h: 44,
    accent: '#94a3b8',
    feeds: 'sql/6-subqueries',
  },
  {
    id: 'sql-theory/7-query-performance',
    label: 'Query Performance',
    kind: 'prerequisite',
    x: COL.left, y: ROW.strings, w: 220, h: 44,
    accent: '#94a3b8',
    feeds: 'sql/7-string-functions',
  },
];

const NODES = [...QUESTIONS, ...THEORY].map((node) => ({
  ...node,
  href: topicUrl(node.id) || '/',
}));

/**
 * The spine down the middle, then one sideways wire per theory node.
 *
 * The four around the split leave and arrive 45 either side of centre so
 * each is its own line end to end.
 */
const EDGES = [
  { from: 'sql/1-select', to: 'sql/2-basic-joins' },
  { from: 'sql/2-basic-joins', to: 'sql/3-aggregate-functions' },
  { from: 'sql/3-aggregate-functions', to: 'sql/4-sorting-and-grouping' },

  {
    from: 'sql/4-sorting-and-grouping',
    to: 'sql/5-advanced-select-and-joins',
    fromOffset: -45,
  },
  { from: 'sql/4-sorting-and-grouping', to: 'sql/6-subqueries', fromOffset: 45 },

  {
    from: 'sql/5-advanced-select-and-joins',
    to: 'sql/7-string-functions',
    toOffset: -45,
  },
  { from: 'sql/6-subqueries', to: 'sql/7-string-functions', toOffset: 45 },

  // One straight horizontal line each, edge to edge, because the theory
  // node and its questions share a row. No offsets: a side wire leaves a
  // vertical face and the spine wires leave horizontal ones, so the two
  // never land on the same point.
  ...THEORY.map((node) => ({ from: node.id, to: node.feeds, side: true })),
];

export default function SqlRoadmap() {
  const { store } = useProgress();

  // Completed pages, by block for the question nodes and by id for the
  // theory ones, since a collection's members are spread across three
  // different blocks. Both are empty until the store loads after
  // hydration, so the server markup and the first client render agree.
  const { doneByBlock, doneById } = React.useMemo(() => {
    const done = store && store.completed ? store.completed : {};
    const byBlock = {};
    for (const page of manifest.pages) {
      if (done[page.id]) byBlock[page.block] = (byBlock[page.block] || 0) + 1;
    }
    return { doneByBlock: byBlock, doneById: done };
  }, [store]);

  /** done and total for a node, whether it is a block or a collection. */
  const progressFor = (nodeId) => {
    const collection = manifest.collections[nodeId];
    if (collection) {
      return {
        done: collection.members.filter((id) => doneById[id]).length,
        total: collection.pages,
        points: collection.points,
      };
    }

    const block = manifest.blocks[nodeId];
    if (!block) return { done: 0, total: 0 };
    return {
      done: Math.min(doneByBlock[nodeId] || 0, block.pages),
      total: block.pages,
      points: block.points,
    };
  };

  // Only shown once there is some: "0m" beside a heading is a reproach,
  // not a statistic.
  const seconds = sectionSeconds(store, SQL_GROUPS);
  const readingTime = seconds ? formatDuration(seconds) : null;

  return (
    <RoadmapGraph
      nodes={NODES}
      edges={EDGES}
      width={VIEW_W}
      height={VIEW_H}
      progressFor={progressFor}
      meta={readingTime}
      idPrefix="csf-sql"
      title="SQL"
      label="SQL questions by section, and the theory each one rests on"
    />
  );
}
