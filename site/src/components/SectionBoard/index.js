/**
 * A section presented as cards rather than as a flowchart.
 *
 * ---- Why not a map ----
 *
 * A flowchart earns its place when there is an order to show. DSA has one:
 * arrays before two pointers before sliding window is a real prerequisite
 * chain, and drawing it says something a list cannot.
 *
 * The schema questions and the system design questions do not have one. You
 * can read Splitwise before the wallet and lose nothing. Drawing a wire
 * between them was inferring an order from a cross-reference in the prose,
 * which made the picture assert something untrue, and the version with the
 * untruths removed was three parallel columns, which is a list with lines
 * drawn on it.
 *
 * So these sections get the shape they actually are: a set of substantial
 * pieces, takeable in any order, each one long enough that where you
 * stopped inside it matters more than whether you finished it.
 *
 * ---- What a card shows that a node could not ----
 *
 * A node had room for a label and a progress bar. A card has room for the
 * reason to read the thing, how long it will take, and the checkpoints
 * themselves as pips, so "three of five, and the next one is the ledger"
 * is visible without opening the page.
 *
 * `lane` items are different: they stand for a whole group in another tab,
 * the CN and DBMS groundwork that system design builds on. They are drawn
 * with a dashed edge and count pages rather than checkpoints, because a
 * lane is somewhere to go rather than something to finish here.
 */

import React from 'react';
import Link from '@docusaurus/Link';
import manifest from '@site/src/data/contentManifest.json';
import useProgress from '@site/src/hooks/useProgress';
import { checkpointsFor, sectionSeconds } from '@site/src/lib/progressStore';
import { formatDuration } from '@site/src/lib/timeTracker';
import styles from './styles.module.css';

/** Reading pace. Deliberately slow: these pages are worked, not skimmed. */
const WORDS_PER_MINUTE = 200;

const minutes = (words) => Math.max(1, Math.round(words / WORDS_PER_MINUTE));

function Pips({ total, done }) {
  return (
    <span className={styles.pips} aria-hidden="true">
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={styles.pip} data-done={i < done ? 'true' : 'false'} />
      ))}
    </span>
  );
}

/** One question: a page, with its own checkpoints. */
function PageCard({ item, store }) {
  const page = manifest.pages.find((entry) => entry.id === item.id);
  if (!page) return null;

  const marks = page.checkpoints ? page.checkpoints.length : 0;
  const done = marks
    ? Math.min(marks, Object.keys(checkpointsFor(store, page.id)).length)
    : 0;
  const finished = marks ? done >= marks : Boolean(store?.completed?.[page.id]);

  // The next unticked checkpoint, which is the one useful thing a card can
  // say that a progress bar cannot.
  //
  // Only on a page somebody has actually started. On an untouched card it
  // is just the first heading restated, which is noise on every card at
  // once, and it makes the board look busier than it is.
  const next =
    marks && done > 0 && !finished
      ? page.checkpoints.find(
          (entry) => !checkpointsFor(store, page.id)[entry.id]
        )
      : null;

  return (
    <Link
      className={styles.card}
      to={page.url}
      style={{ '--card-accent': item.accent }}
      data-state={finished ? 'done' : done > 0 ? 'started' : 'new'}>
      <span className={styles.stripe} aria-hidden="true" />

      <span className={styles.head}>
        <span className={styles.label}>{item.label}</span>
        <span className={styles.difficulty} data-level={page.difficulty}>
          {page.difficulty}
        </span>
      </span>

      <span className={styles.hook}>{item.hook}</span>

      <span className={styles.foot}>
        {marks > 0 && <Pips total={marks} done={done} />}
        <span className={styles.meta}>
          {marks > 0
            ? finished
              ? 'Done'
              : `${done} of ${marks}`
            : finished
              ? 'Done'
              : 'Not started'}
          <span className={styles.dot} aria-hidden="true" />
          {minutes(page.words)} min
        </span>
      </span>

      {next && (
        <span className={styles.next}>
          Next: {next.label || `checkpoint ${done + 1}`}
        </span>
      )}
    </Link>
  );
}

/** One lane from another tab: a place to go, not a thing to finish here. */
function LaneCard({ item, store }) {
  const group = manifest.groups[item.group];
  if (!group) return null;

  const done = manifest.pages.filter(
    (page) => page.group === item.group && store?.completed?.[page.id]
  ).length;

  return (
    <Link
      className={`${styles.card} ${styles.lane}`}
      to={item.href}
      style={{ '--card-accent': item.accent }}
      data-state={done > 0 ? 'started' : 'new'}>
      <span className={styles.stripe} aria-hidden="true" />

      <span className={styles.head}>
        <span className={styles.label}>{item.label}</span>
        <span className={styles.elsewhere}>in CS Fundamentals</span>
      </span>

      <span className={styles.hook}>{item.hook}</span>

      <span className={styles.foot}>
        <span className={styles.track} aria-hidden="true">
          <span
            className={styles.fill}
            style={{ width: `${(done / group.pages) * 100}%` }}
          />
        </span>
        <span className={styles.meta}>
          {done} of {group.pages} read
        </span>
      </span>
    </Link>
  );
}

export default function SectionBoard({ title, groups, timeGroups = [] }) {
  const { store } = useProgress();

  // Only shown once there is some: "0m" beside a heading is a reproach,
  // not a statistic.
  const seconds = sectionSeconds(store, timeGroups);
  const readingTime = seconds ? formatDuration(seconds) : null;

  return (
    <section className={styles.board}>
      <p className={styles.boardTitle}>
        <span className={styles.rule} aria-hidden="true" />
        {title}
        {readingTime && <span className={styles.boardMeta}>{readingTime}</span>}
      </p>

      {groups.map((group) => (
        <div key={group.title} className={styles.group}>
          <h3 className={styles.groupTitle}>
            {group.title}
            {group.note && <span className={styles.groupNote}>{group.note}</span>}
          </h3>

          <div className={styles.cards}>
            {group.items.map((item) =>
              item.group ? (
                <LaneCard key={item.group} item={item} store={store} />
              ) : (
                <PageCard key={item.id} item={item} store={store} />
              )
            )}
          </div>
        </div>
      ))}
    </section>
  );
}
