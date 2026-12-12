/**
 * What is inside a block.
 *
 * Reached by pressing a node on any of the four maps. The node used to open
 * the block's first page, which is the right answer once and the wrong one
 * every time after, and left the thirteenth question reachable only through
 * the twelve in front of it.
 *
 * A query parameter rather than a path, for the reason the progress page
 * gives: Docusaurus checks anchors against the headings it collected from
 * MDX and warns about every id a React page writes for itself. Block keys
 * also hold a slash for DSA, which a path would have to escape.
 *
 * With no block named, or one the manifest does not know, this lists every
 * block instead of showing an error. A wrong link should land somewhere
 * useful.
 */

import Layout from '@theme/Layout';
import Link from '@docusaurus/Link';
import { useLocation } from '@docusaurus/router';
import React, { useMemo } from 'react';
import manifest from '@site/src/data/contentManifest.json';
import useProgress from '@site/src/hooks/useProgress';
import { timesLabel } from '@site/src/lib/progressStore';
import {
  BLOCK_FOR_SLUG,
  mapForGroup,
  minutesFor,
  pagesInBlock,
  topicUrl,
} from '@site/src/lib/topics';
import styles from './topics.module.css';

const DIFFICULTY = {
  easy: { label: 'Easy', level: 'easy' },
  medium: { label: 'Med.', level: 'medium' },
  hard: { label: 'Hard', level: 'hard' },
};

function Chevron() {
  return (
    <svg
      className={styles.chevron}
      viewBox="0 0 20 20"
      aria-hidden="true"
      focusable="false">
      <path
        d="M7.5 4l6 6-6 6"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function Tick() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <path
        d="M4 10.5l4 4 8-9"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * One page in the list.
 *
 * The state marker is the leftmost thing on the row, because scanning for
 * what is left to do is the reason anybody opened this page, and a column
 * of marks reads in one pass where a column of titles does not.
 */
function Row({ page, index, state, times, next }) {
  const difficulty = DIFFICULTY[page.difficulty] || DIFFICULTY.medium;

  // Ticked has to be above zero, not merely possible. Counting checkpoints
  // alone drew "0/6" in amber on every page that has any, so six untouched
  // pages read as six part-finished ones.
  const partial = state.ticked > 0 && state.total > 0 && !state.done;

  return (
    <li>
      <Link
        className={styles.row}
        to={page.url}
        data-done={state.done ? 'true' : 'false'}
        data-next={next ? 'true' : 'false'}>
        <span className={styles.index}>{index}</span>

        <span
          className={styles.mark}
          data-done={state.done ? 'true' : 'false'}
          aria-hidden="true">
          {state.done ? <Tick /> : partial ? `${state.ticked}/${state.total}` : null}
        </span>

        <span className={styles.title}>
          <span className={styles.titleText}>{page.title}</span>
          {next ? <span className={styles.next}>Next</span> : null}
        </span>

        <span className={styles.meta}>
          {state.done ? (
            <span
              className={styles.times}
              title={`Completed ${timesLabel(Math.max(1, times))}`}>
              {Math.max(1, times)}&times;
            </span>
          ) : null}
          <span className={styles.minutes}>{minutesFor(page.words)} min</span>
          <span className={styles.difficulty} data-level={difficulty.level}>
            {difficulty.label}
          </span>
        </span>

        <Chevron />

        <span className={styles.srOnly}>
          {state.done
            ? 'Completed'
            : partial
              ? `${state.ticked} of ${state.total} checkpoints`
              : 'Not started'}
        </span>
      </Link>
    </li>
  );
}

/** The fallback, and a decent page in its own right. */
function AllBlocks() {
  return (
    <>
      <h1 className={styles.heading}>Every block</h1>
      <p className={styles.lede}>
        Pick a block to see what is in it.
      </p>
      <ul className={styles.blockList}>
        {Object.entries(manifest.blocks).map(([key, block]) => (
          <li key={key}>
            <Link className={styles.blockRow} to={topicUrl(key)}>
              <span className={styles.blockLabel}>{block.label}</span>
              <span className={styles.blockCount}>
                {block.pages} page{block.pages === 1 ? '' : 's'}
              </span>
              <Chevron />
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

function Block({ blockKey }) {
  const block = manifest.blocks[blockKey];
  const { store, isComplete, completionCount } = useProgress();
  const pages = useMemo(() => pagesInBlock(blockKey), [blockKey]);

  // Checkpoint ticks come straight off the store rather than through the
  // hook, which answers one page at a time and would mean a hook call per
  // checkpoint per row.
  const marks = store?.checkpoints || {};

  const rows = pages.map((page) => {
    const total = page.checkpoints ? page.checkpoints.length : 0;
    const ticked = total
      ? Math.min(total, Object.keys(marks[page.id] || {}).length)
      : 0;
    return {
      page,
      state: { done: isComplete(page.id), ticked, total },
      times: completionCount(page.id),
    };
  });

  const done = rows.filter((row) => row.state.done).length;
  const minutes = pages.reduce((sum, page) => sum + minutesFor(page.words), 0);

  // Once some of it is behind you, what is left is the useful number. The
  // total stops being a plan and becomes a reminder of how long it was.
  const left = rows
    .filter((row) => !row.state.done)
    .reduce((sum, row) => sum + minutesFor(row.page.words), 0);
  const back = mapForGroup(block.group);

  // Only once something has been finished. "Pick up here" on the first row
  // of an untouched block is just an arrow pointing at the obvious.
  const nextIndex = done > 0 ? rows.findIndex((row) => !row.state.done) : -1;

  return (
    <>
      <Link className={styles.back} to={back.url}>
        &larr; {back.label}
      </Link>

      <h1 className={styles.heading}>{block.label}</h1>

      <div
        className={styles.meter}
        role="progressbar"
        aria-valuenow={done}
        aria-valuemin={0}
        aria-valuemax={block.pages}
        aria-label={`${done} of ${block.pages} pages finished`}>
        <div
          className={styles.meterFill}
          style={{ width: `${block.pages ? (done / block.pages) * 100 : 0}%` }}
        />
      </div>

      <p className={styles.lede}>
        <span className={styles.ledeStrong}>
          {done} of {block.pages}
        </span>
        &nbsp;done
        <span className={styles.dot}>&middot;</span>
        {block.points} point{block.points === 1 ? '' : 's'}
        <span className={styles.dot}>&middot;</span>
        {done > 0
          ? `about ${left} min left`
          : `about ${minutes} min of reading`}
      </p>

      <ul className={styles.list}>
        {rows.map((row, i) => (
          <Row
            key={row.page.id}
            page={row.page}
            index={i + 1}
            state={row.state}
            times={row.times}
            next={i === nextIndex}
          />
        ))}
      </ul>
    </>
  );
}

export default function Topics() {
  const { search } = useLocation();
  const slug = new URLSearchParams(search).get('b') || '';
  const blockKey = BLOCK_FOR_SLUG.get(slug) || '';
  const known = Boolean(blockKey && manifest.blocks[blockKey]);
  const title = known ? manifest.blocks[blockKey].label : 'Every block';

  return (
    <Layout
      title={title}
      description="The pages in this block, and which of them you have finished.">
      <main className={styles.page}>
        {known ? <Block blockKey={blockKey} /> : <AllBlocks />}
      </main>
    </Layout>
  );
}
