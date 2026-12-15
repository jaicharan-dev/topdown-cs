/**
 * The SQL section, as one flowchart.
 *
 * The section holds LeetCode's SQL 50 today and is named for the subject
 * rather than for that one study plan, so later material can land beside
 * it without the tab lying about what is in it.
 *
 * Eight nodes rather than fifty six, one per section. The other maps make
 * a node a topic and the DSA map makes one a category of questions; fifty
 * six boxes would be a list with lines drawn on it, which is not a map of
 * anything.
 *
 * ---- Why this shape ----
 *
 * SQL Essentials sits at the top because it is the only section that is
 * not a set of questions. It is the theory the fifty keep reaching for,
 * NULL and three-valued logic, what OVER actually does, frames, the set
 * operators, dates, sargability, and every one of the fifty now links back
 * into it from a Background line. A reader can skip it and start at Select;
 * the wire says which way the dependency runs, not that it is compulsory.
 *
 * The study plan is a sequence, and a sequence drawn honestly is a column
 * of seven, which is tall and says nothing. What the column hides is that
 * the last three sections do not depend on each other in a line: advanced
 * joins and subqueries both grow out of sorting and grouping, separately,
 * and the string section leans on both. So the spine splits once and
 * rejoins once, which is the shape the content actually has.
 *
 * The dependencies are the ones the pages themselves claim, not an opinion
 * imposed afterwards:
 *
 *   Select feeds everything. NULL is not a value, sargability and the
 *   clause evaluation order are all introduced there and used in every
 *   later section.
 *
 *   Basic Joins feeds Aggregate Functions, because five of those eight
 *   pages aggregate over a join and the first thing they have to check is
 *   whether the join can multiply rows.
 *
 *   Aggregate Functions feeds Sorting and Grouping, which is where the
 *   counting family settled in the former gets used to decide what a
 *   GROUP BY can and cannot produce.
 *
 *   Sorting and Grouping feeds both Advanced Select and Joins and
 *   Subqueries. Greatest n per group arrives in the first and is picked up
 *   by both, and the empty-group rule from Biggest Single Number is what
 *   Count Salary Categories and Second Highest Salary are built on.
 *
 *   Both of those feed String Functions, whose Second Highest Salary needs
 *   DENSE_RANK from Department Top Three Salaries, and whose List the
 *   Products Ordered in a Period is the WHERE against HAVING distinction
 *   from the grouping section.
 *
 * Node ids are manifest block keys, so the progress lookup needs no
 * translation table and a renamed directory breaks the build rather than
 * silently drawing an empty bar.
 *
 * Same viewBox width as the other four maps, so a label is the same size
 * whichever tab you are on.
 */

import React from 'react';
import manifest from '@site/src/data/contentManifest.json';
import useProgress from '@site/src/hooks/useProgress';
import { sectionSeconds } from '@site/src/lib/progressStore';
import { formatDuration } from '@site/src/lib/timeTracker';
import RoadmapGraph from '@site/src/components/RoadmapGraph';
import { topicUrl } from '@site/src/lib/topics';

const VIEW_W = 1130;
const VIEW_H = 934;

export const SQL_GROUPS = ['sql'];

/** Seven rows, 134 apart, which is the pitch the other maps use. */
const ROW = {
  essentials: 62,
  entry: 196,
  joins: 330,
  aggregates: 464,
  grouping: 598,
  split: 732,
  strings: 866,
};

const NODES = [
  // Theory rather than questions, which is why it is the only node above
  // the spine rather than on it.
  {
    id: 'sql/0-essentials',
    label: 'SQL Essentials',
    x: 565, y: ROW.essentials, w: 200, h: 48,
    accent: '#c084fc',
  },
  {
    id: 'sql/1-select',
    label: 'Select',
    x: 565, y: ROW.entry, w: 155, h: 48,
    accent: '#60a5fa',
  },
  {
    id: 'sql/2-basic-joins',
    label: 'Basic Joins',
    x: 565, y: ROW.joins, w: 175, h: 44,
    accent: '#34d399',
  },
  {
    id: 'sql/3-aggregate-functions',
    label: 'Aggregate Functions',
    x: 565, y: ROW.aggregates, w: 225, h: 44,
    accent: '#fb923c',
  },
  {
    id: 'sql/4-sorting-and-grouping',
    label: 'Sorting & Grouping',
    x: 565, y: ROW.grouping, w: 210, h: 44,
    accent: '#a78bfa',
  },

  // The spine splits. Neither of these two depends on the other.
  {
    id: 'sql/5-advanced-select-and-joins',
    label: 'Advanced Select & Joins',
    x: 380, y: ROW.split, w: 245, h: 44,
    accent: '#38bdf8',
  },
  {
    id: 'sql/6-subqueries',
    label: 'Subqueries',
    x: 760, y: ROW.split, w: 165, h: 44,
    accent: '#f43f5e',
  },

  // And rejoins.
  {
    id: 'sql/7-string-functions',
    label: 'String Functions',
    x: 565, y: ROW.strings, w: 200, h: 44,
    accent: '#facc15',
  },
].map((node) => ({ ...node, href: topicUrl(node.id) || '/' }));

/**
 * Every edge travels exactly one row, so no wire doubles back or passes a
 * box it does not end at.
 *
 * The top four are dead vertical, because those nodes share a column. The
 * four around the split leave and arrive 45 either side of centre rather
 * than from one point, so each is its own line end to end. Seven wires is
 * few enough that separate reads better than a shared stem, which is the
 * same call the DB Design map makes and the opposite of the one the System
 * Design map needs at twenty-seven.
 *
 * The horizontal runs do not overlap. At the split the two lanes cover
 * 380..520 and 610..760; at the rejoin, the same. Ninety pixels of clear
 * air between each pair.
 */
const EDGES = [
  { from: 'sql/0-essentials', to: 'sql/1-select' },
  { from: 'sql/1-select', to: 'sql/2-basic-joins' },
  { from: 'sql/2-basic-joins', to: 'sql/3-aggregate-functions' },
  { from: 'sql/3-aggregate-functions', to: 'sql/4-sorting-and-grouping' },

  {
    from: 'sql/4-sorting-and-grouping',
    to: 'sql/5-advanced-select-and-joins',
    fromOffset: -45,
  },
  {
    from: 'sql/4-sorting-and-grouping',
    to: 'sql/6-subqueries',
    fromOffset: 45,
  },

  {
    from: 'sql/5-advanced-select-and-joins',
    to: 'sql/7-string-functions',
    toOffset: -45,
  },
  {
    from: 'sql/6-subqueries',
    to: 'sql/7-string-functions',
    toOffset: 45,
  },
];

export default function SqlRoadmap() {
  const { store } = useProgress();

  // Completed pages per block. All zeros until the store loads after
  // hydration, so the server markup and the first client render agree.
  const doneByBlock = React.useMemo(() => {
    const done = store && store.completed ? store.completed : {};
    const out = {};
    for (const page of manifest.pages) {
      if (done[page.id]) out[page.block] = (out[page.block] || 0) + 1;
    }
    return out;
  }, [store]);

  /** done and total for a node, both from the manifest so they cannot disagree. */
  const progressFor = (nodeId) => {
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
      label="SQL, by section and what each one builds on"
    />
  );
}
