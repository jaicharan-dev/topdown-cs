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
 * With no block named, or one the manifest does not know, this lists the
 * five roadmaps instead of showing an error. A wrong link should land
 * somewhere useful, and that state is no longer only a fallback: it is
 * where the Topics tab in the bottom bar goes.
 *
 * ---- What the page is for ----
 *
 * Two questions, in this order. "Where do I go next", which the button at
 * the top answers by name so it takes one press rather than a scan. Then
 * "what is left", which the list answers. Everything here serves one of
 * those two; the breakdown doubles as a filter because on a twenty page
 * block the useful question is usually "what easy ones are left", and that
 * was previously answered by reading every row.
 */

import Layout from '@theme/Layout';
import Link from '@docusaurus/Link';
import { useLocation } from '@docusaurus/router';
import React, { useMemo, useState } from 'react';
import manifest from '@site/src/data/contentManifest.json';
import useProgress from '@site/src/hooks/useProgress';
import { summarise, timesLabel } from '@site/src/lib/progressStore';
import {
  BLOCK_FOR_SLUG,
  blockInfo,
  isCollection,
  mapForGroup,
  minutesFor,
  pagesInBlock,
  roadmaps,
  siblingBlocks,
} from '@site/src/lib/topics';
import styles from './topics.module.css';

const DIFFICULTY = {
  easy: { label: 'Easy', level: 'easy' },
  medium: { label: 'Med.', level: 'medium' },
  hard: { label: 'Hard', level: 'hard' },
};

/** The filter row, in the order a block is usually worked through. */
const BANDS = [
  { key: 'easy', label: 'Easy' },
  { key: 'medium', label: 'Medium' },
  { key: 'hard', label: 'Hard' },
];

function Tick({ className }) {
  return (
    <svg
      className={className}
      viewBox="0 0 20 20"
      aria-hidden="true"
      focusable="false">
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

function Chevron({ className }) {
  return (
    <svg
      className={className}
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
          {state.done ? (
            <Tick className={styles.markTick} />
          ) : partial ? (
            `${state.ticked}/${state.total}`
          ) : null}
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

        <Chevron className={styles.chevron} />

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

/**
 * Where you land with no block named: the five roadmaps.
 *
 * This used to list all fifty-three blocks and collections at once, in
 * whatever order Object.entries handed them over, which reads as
 * alphabetical and means a reader looking for arrays meets CN Additional
 * first. It was written as a fallback for a bad link and then became the
 * page the Topics tab opens, which is a different job and a worse fit.
 *
 * A block is chosen from a roadmap, where its place in the order and what
 * leads into it are the whole point of the picture. Naming all of them
 * again in a flat list says less and takes more scrolling. So this names
 * the five maps instead, and the map does the rest.
 */
function Roadmaps() {
  const { ready, store } = useProgress();
  const maps = useMemo(() => roadmaps(), []);

  // Nothing is counted until the store has loaded. Rendering a 0 / 169 that
  // becomes 8 / 169 a moment later is a worse answer than the page total on
  // its own, and the server has no store at all, so the first paint here
  // has to match what it sent.
  const summary = ready ? summarise(store, manifest) : null;

  return (
    <>
      <h1 className={styles.heading}>Topics</h1>
      <p className={styles.lede}>
        Pick a roadmap. The blocks are on the map, in the order they are
        meant to be met.
      </p>
      <ul className={styles.blockList}>
        {maps.map((map) => {
          const done = summary
            ? map.groups.reduce(
                (sum, group) =>
                  sum + ((summary.groups[group] || {}).completedPages || 0),
                0
              )
            : null;
          const percent =
            done !== null && map.pages ? Math.round((done / map.pages) * 100) : 0;

          return (
            <li key={map.tab}>
              <Link className={styles.mapRow} to={map.href}>
                <span className={styles.mapMain}>
                  <span className={styles.blockLabel}>{map.label}</span>
                  {/* The bar only appears once there is something true to
                      say with it. An empty track under every roadmap is
                      five reminders that nobody is signed in. */}
                  {done !== null && (
                    <span className={styles.meter} aria-hidden="true">
                      <span
                        className={styles.meterFill}
                        style={{ width: `${percent}%` }}
                      />
                    </span>
                  )}
                </span>
                <span className={styles.blockCount}>
                  {done !== null ? `${done} / ${map.pages}` : `${map.pages} pages`}
                </span>
                <Chevron className={styles.chevron} />
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function Block({ blockKey }) {
  const block = blockInfo(blockKey);
  const borrowed = isCollection(blockKey) ? block.borrowed : [];
  const { store, isComplete, completionCount } = useProgress();
  const pages = useMemo(() => pagesInBlock(blockKey), [blockKey]);
  const [band, setBand] = useState('all');

  // Checkpoint ticks come straight off the store rather than through the
  // hook, which answers one page at a time and would mean a hook call per
  // checkpoint per row.
  const marks = store?.checkpoints || {};

  const rows = pages.map((page, i) => {
    const total = page.checkpoints ? page.checkpoints.length : 0;
    const ticked = total
      ? Math.min(total, Object.keys(marks[page.id] || {}).length)
      : 0;
    return {
      page,
      // Fixed at the page's place in the block, so filtering the list does
      // not renumber it. A question is the fifth one whether or not the
      // four before it are on screen.
      index: i + 1,
      state: { done: isComplete(page.id), ticked, total },
      times: completionCount(page.id),
    };
  });

  const done = rows.filter((row) => row.state.done).length;
  const left = rows.filter((row) => !row.state.done);
  const minutesLeft = left.reduce(
    (sum, row) => sum + minutesFor(row.page.words),
    0
  );
  const minutesAll = pages.reduce((sum, page) => sum + minutesFor(page.words), 0);

  const back = mapForGroup(block.group);
  const { prev, next: nextBlock } = siblingBlocks(blockKey);

  // The one to open. First unfinished in block order, which is the order
  // the questions were written to be met in.
  const resume = left.length ? left[0].page : null;
  const finished = done === block.pages && block.pages > 0;

  const shown = band === 'all'
    ? rows
    : rows.filter((row) => row.page.difficulty === band);

  const doneIn = (key) =>
    rows.filter((row) => row.page.difficulty === key && row.state.done).length;

  return (
    <>
      <Link className={styles.back} to={back.url}>
        &larr; {back.label}
      </Link>

      <header className={styles.hero}>
        <div className={styles.heroTop}>
          <div className={styles.heroText}>
            <h1 className={styles.heading}>{block.label}</h1>
            <p className={styles.lede}>
              {block.pages}{' '}
              {isCollection(blockKey)
                ? `page${block.pages === 1 ? '' : 's'}`
                : `question${block.pages === 1 ? '' : 's'}`}
              <span className={styles.dot}>&middot;</span>
              {block.points} point{block.points === 1 ? '' : 's'}
              <span className={styles.dot}>&middot;</span>
              about {minutesAll} min
            </p>

            {/* Some of these pages live in DBMS, because a DBMS reader
                needs them too. They are not copies: the same page is
                listed in both places and ticking it anywhere ticks it
                everywhere, which is the point of listing it twice. */}
            {borrowed.length > 0 ? (
              <p className={styles.note}>
                Some of these pages also sit in{' '}
                {borrowed
                  .map((group) => manifest.groups[group]?.label || group)
                  .join(' and ')}
                . Reading one there marks it done here too.
              </p>
            ) : null}
          </div>

          {/* Named, not just "continue". Knowing which question it is
              before pressing is the difference between a shortcut and a
              gamble. */}
          {resume ? (
            <Link className={styles.cta} to={resume.url}>
              <span className={styles.ctaKicker}>
                {done > 0 ? 'Continue' : 'Start here'}
              </span>
              <span className={styles.ctaTitle}>{resume.title}</span>
            </Link>
          ) : nextBlock ? (
            <Link className={styles.cta} to={nextBlock.url}>
              <span className={styles.ctaKicker}>Block finished, next up</span>
              <span className={styles.ctaTitle}>{nextBlock.label}</span>
            </Link>
          ) : null}
        </div>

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

        <p className={styles.progressLine} data-done={finished ? 'true' : 'false'}>
          {finished ? (
            <>
              <Tick className={styles.progressTick} />
              All {block.pages} done
            </>
          ) : (
            <>
              <span className={styles.progressStrong}>
                {done} of {block.pages}
              </span>
              &nbsp;done
              <span className={styles.dot}>&middot;</span>
              about {minutesLeft} min left
            </>
          )}
        </p>
      </header>

      {/* The breakdown and the filter are the same control. Both answers
          are wanted at the same moment, and two rows of chips saying the
          same numbers would be one row too many. */}
      <div className={styles.filters} role="group" aria-label="Filter by difficulty">
        <button
          type="button"
          className={styles.filter}
          data-active={band === 'all' ? 'true' : 'false'}
          onClick={() => setBand('all')}>
          All
          <span className={styles.filterCount}>
            {done}/{block.pages}
          </span>
        </button>

        {BANDS.filter((entry) => block[entry.key] > 0).map((entry) => (
          <button
            key={entry.key}
            type="button"
            className={styles.filter}
            data-level={entry.key}
            data-active={band === entry.key ? 'true' : 'false'}
            onClick={() => setBand(band === entry.key ? 'all' : entry.key)}>
            {entry.label}
            <span className={styles.filterCount}>
              {doneIn(entry.key)}/{block[entry.key]}
            </span>
          </button>
        ))}
      </div>

      <ul className={styles.list}>
        {shown.map((row) => (
          <Row
            key={row.page.id}
            page={row.page}
            index={row.index}
            state={row.state}
            times={row.times}
            next={Boolean(resume) && done > 0 && row.page.id === resume.id}
          />
        ))}
      </ul>

      {(prev || nextBlock) && (
        <nav className={styles.siblings} aria-label="Nearby blocks">
          {/* Two lines of text, not two panels. The arrow says which way
              each one goes, so the words "previous" and "next" were only
              ever there to fill the box they sat in; they live on in the
              label a screen reader hears. */}
          {prev ? (
            <Link
              className={styles.sibling}
              to={prev.url}
              data-side="prev"
              aria-label={`Previous block: ${prev.label}`}>
              <span aria-hidden="true">&larr;</span>
              <span className={styles.siblingLabel}>{prev.label}</span>
            </Link>
          ) : (
            <span />
          )}
          {nextBlock ? (
            <Link
              className={styles.sibling}
              to={nextBlock.url}
              data-side="next"
              aria-label={`Next block: ${nextBlock.label}`}>
              <span className={styles.siblingLabel}>{nextBlock.label}</span>
              <span aria-hidden="true">&rarr;</span>
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </>
  );
}

export default function Topics() {
  const { search } = useLocation();
  const slug = new URLSearchParams(search).get('b') || '';
  const blockKey = BLOCK_FOR_SLUG.get(slug) || '';
  const known = Boolean(blockKey && blockInfo(blockKey));
  const title = known ? blockInfo(blockKey).label : 'Topics';

  return (
    <Layout
      title={title}
      description={
        known
          ? 'The pages in this block, and which of them you have finished.'
          : 'The five roadmaps, and how far through each of them you are.'
      }>
      <main className={styles.page}>
        {known ? <Block blockKey={blockKey} /> : <Roadmaps />}
      </main>
    </Layout>
  );
}
