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
 * Six rows at the 134 pitch the other maps use, starting at 120 rather
 * than 62 to leave headroom for the first theory node, which sits 67 above
 * its row and would otherwise be off the top of the canvas.
 *
 * Three columns: theory left at 170, the spine at 565, theory right at 945.
 * The split row carries four nodes and is the tight one, so its two
 * question nodes are pulled in to 450 and 700, which leaves 37 clear
 * either side of the theory columns.
 *
 * Every theory edge runs from a node half a row up and off to one side,
 * down into the spine. The renderer draws source bottom to target top, so
 * a sideways node on the same row would draw a wire backwards; the half
 * row offset is what makes an existing connector do the right thing.
 */

import React from 'react';
import manifest from '@site/src/data/contentManifest.json';
import useProgress from '@site/src/hooks/useProgress';
import { sectionSeconds } from '@site/src/lib/progressStore';
import { formatDuration } from '@site/src/lib/timeTracker';
import RoadmapGraph from '@site/src/components/RoadmapGraph';
import { topicUrl } from '@site/src/lib/topics';

const VIEW_W = 1130;
const VIEW_H = 884;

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

/** Six question rows, 134 apart. */
const ROW = {
  entry: 120,
  joins: 254,
  aggregates: 388,
  grouping: 522,
  split: 656,
  strings: 790,
};

/** A theory node sits this far above the row it feeds. */
const LIFT = 67;

const COL = { left: 170, spine: 565, right: 945 };

const QUESTIONS = [
  {
    id: 'sql/1-select',
    label: 'Select',
    x: COL.spine, y: ROW.entry, w: 155, h: 48,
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
    x: 450, y: ROW.split, w: 235, h: 44,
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
 * Theory, alternating sides so no two consecutive wires come from the same
 * direction. `kind: 'prerequisite'` is the renderer's existing style for a
 * node that is supporting material rather than the main line, which is
 * what these are, and several of them genuinely do live in another tab.
 */
const THEORY = [
  {
    id: 'sql-theory/1-query-mechanics',
    label: 'Query Mechanics',
    kind: 'prerequisite',
    x: COL.left, y: ROW.entry - LIFT, w: 210, h: 42,
    accent: '#94a3b8',
    feeds: 'sql/1-select',
  },
  {
    id: 'sql-theory/2-nulls-and-duplicates',
    label: 'NULL & Duplicates',
    kind: 'prerequisite',
    x: COL.right, y: ROW.joins - LIFT, w: 215, h: 42,
    accent: '#94a3b8',
    feeds: 'sql/2-basic-joins',
  },
  {
    id: 'sql-theory/3-shaping-results',
    label: 'Shaping Results',
    kind: 'prerequisite',
    x: COL.left, y: ROW.aggregates - LIFT, w: 205, h: 42,
    accent: '#94a3b8',
    feeds: 'sql/3-aggregate-functions',
  },
  {
    id: 'sql-theory/4-text-and-dates',
    label: 'Text & Dates',
    kind: 'prerequisite',
    x: COL.right, y: ROW.grouping - LIFT, w: 180, h: 42,
    accent: '#94a3b8',
    feeds: 'sql/4-sorting-and-grouping',
  },
  {
    id: 'sql-theory/5-window-functions',
    label: 'Window Functions',
    kind: 'prerequisite',
    x: COL.left, y: ROW.split - LIFT, w: 215, h: 42,
    accent: '#94a3b8',
    feeds: 'sql/5-advanced-select-and-joins',
  },
  {
    id: 'sql-theory/6-subquery-forms',
    label: 'Subquery Forms',
    kind: 'prerequisite',
    x: COL.right, y: ROW.split - LIFT, w: 200, h: 42,
    accent: '#94a3b8',
    feeds: 'sql/6-subqueries',
  },
  {
    id: 'sql-theory/7-query-performance',
    label: 'Query Performance',
    kind: 'prerequisite',
    x: COL.left, y: ROW.strings - LIFT, w: 220, h: 42,
    accent: '#94a3b8',
    feeds: 'sql/7-string-functions',
  },
];

const NODES = [...QUESTIONS, ...THEORY].map((node) => ({
  ...node,
  href: topicUrl(node.id) || '/',
}));

/**
 * The spine, then one wire per theory node into the section it serves.
 *
 * The four around the split leave and arrive 45 either side of centre so
 * each is its own line end to end. Theory wires land offset too, on the
 * side the theory node sits, so a question node with both a spine wire and
 * a theory wire does not take them both on the same point.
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

  ...THEORY.map((node) => ({
    from: node.id,
    to: node.feeds,
    // Land left of centre for a node on the left, right of centre for one
    // on the right, so the theory wire and the spine wire stay apart.
    toOffset: node.x < COL.spine ? -40 : 40,
  })),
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
      };
    }

    const block = manifest.blocks[nodeId];
    if (!block) return { done: 0, total: 0 };
    return {
      done: Math.min(doneByBlock[nodeId] || 0, block.pages),
      total: block.pages,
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
