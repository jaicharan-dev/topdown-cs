/**
 * A section as a route: stations down a track, rather than a list.
 *
 * ---- Why a route ----
 *
 * These sections are sets of independent pieces, which is why they stopped
 * being flowcharts: nothing has to be read before anything else. But a grid
 * of equal cards with no order has the opposite problem. It gives a reader
 * nowhere to start, and somewhere to start is most of what makes a person
 * begin.
 *
 * So there is a suggested order and the page draws it, while the cards stay
 * ordinary links that can be taken in any sequence. The track says "this
 * way" without claiming a prerequisite, which is the honest version of what
 * the flowchart was pretending to say.
 *
 * ---- One column, not a zigzag ----
 *
 * The first attempt alternated the cards either side of a central track,
 * which is what a timeline does with dates. It does not work with cards:
 * every row began its text at a different place, so there was no column to
 * read down, and half the width sat empty beside each card.
 *
 * The track runs down the left of a centred column instead and every card
 * hangs off it in the same place. Same layout on a phone, which is the
 * version that looked right first.
 *
 * ---- Why the cards say almost nothing ----
 *
 * An earlier version put a sentence of hook, a difficulty, a time, five
 * pips and a next-checkpoint line on every card. Six of those at once is a
 * wall, and a reader is then choosing between six things rather than
 * reading about one. A station is a name and a line of small print; the
 * detail is one click away on the page itself.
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

/* The geometry, in pixels, shared with the stylesheet. The track is its own
   narrow strip down the left, so these are real pixels rather than
   percentages and the svg needs no measuring: it is right in the
   server-rendered HTML and never a frame late. */
const LANE = 60;
const TRACK_X = 29;
const ROW = 104;

/**
 * How far the line bows out between two stations.
 *
 * 20, not 26: at 26 the leftward bow reaches x = 3, which on a phone is
 * hard against the edge of the screen and reads as the trail falling off
 * rather than bending.
 */
const BOW = 20;

const minutes = (words) => Math.max(1, Math.round(words / WORDS_PER_MINUTE));
const stationY = (i) => ROW * i + ROW / 2;

/**
 * The line through the stations.
 *
 * Every station sits on the same x, and the line leaves each one, bows to
 * one side, and comes back for the next. Alternating the bow is what makes
 * it read as a road rather than a ruler, and keeping the stations in one
 * column is what keeps the numbers scannable.
 *
 * `upto` draws a shorter version of the same line, for the part travelled.
 */
function trackPath(count, upto = count) {
  const n = Math.min(count, Math.max(0, upto));
  if (n <= 0) return '';

  const parts = [`M ${TRACK_X} 0`];
  for (let i = 0; i < n; i += 1) {
    const y = stationY(i);
    const prevY = i === 0 ? 0 : stationY(i - 1);
    const bow = TRACK_X + (i % 2 === 0 ? -BOW : BOW);
    parts.push(
      `C ${bow} ${prevY + (y - prevY) * 0.35}` +
        ` ${bow} ${prevY + (y - prevY) * 0.65}` +
        ` ${TRACK_X} ${y}`
    );
  }

  // A short tail past the last station, so the line reads as a road that
  // carries on rather than one that stops dead at the final dot.
  if (n === count) {
    const lastY = stationY(count - 1);
    const bow = TRACK_X + (count % 2 === 0 ? -BOW : BOW);
    parts.push(
      `C ${bow} ${lastY + ROW * 0.2} ${bow} ${lastY + ROW * 0.35}` +
        ` ${TRACK_X} ${lastY + ROW / 2}`
    );
  }
  return parts.join(' ');
}

/** How far along somebody has got with one stop. */
function progressOf(item, store) {
  if (item.group) {
    const group = manifest.groups[item.group];
    const done = manifest.pages.filter(
      (page) => page.group === item.group && store?.completed?.[page.id]
    ).length;
    return { done, total: group ? group.pages : 0, started: done > 0 };
  }

  const page = manifest.pages.find((entry) => entry.id === item.id);
  if (!page) return { done: 0, total: 0, started: false };

  const marks = page.checkpoints ? page.checkpoints.length : 0;
  const ticked = marks
    ? Math.min(marks, Object.keys(checkpointsFor(store, page.id)).length)
    : 0;
  const finished = marks
    ? ticked >= marks
    : Boolean(store?.completed?.[page.id]);
  return {
    done: ticked,
    total: marks,
    started: ticked > 0 || finished,
    finished,
    page,
  };
}

function Station({ item, index, store }) {
  const { done, total, started, finished, page } = progressOf(item, store);
  if (!page) return null;

  const state = finished ? 'done' : started ? 'started' : 'new';

  return (
    <li
      className={styles.station}
      data-state={state}
      style={{ '--accent': item.accent }}>
      <span className={styles.dot} aria-hidden="true">
        {finished ? '' : index + 1}
      </span>
      <span className={styles.spur} aria-hidden="true" />

      <Link className={styles.card} to={page.url}>
        <span className={styles.label}>{item.label}</span>
        <span className={styles.meta}>
          <span className={styles.level}>{page.difficulty}</span>
          <span className={styles.sep} aria-hidden="true" />
          {minutes(page.words)} min
          {started && !finished && total > 0 && (
            <>
              <span className={styles.sep} aria-hidden="true" />
              {done} of {total}
            </>
          )}
        </span>
        {started && total > 0 && (
          <span className={styles.progress} aria-hidden="true">
            <span
              className={styles.fill}
              style={{ width: `${(done / total) * 100}%` }}
            />
          </span>
        )}
      </Link>
    </li>
  );
}

/** A leg of the route: a heading, a track, and the stations on it. */
function Leg({ group, store }) {
  const items = group.items;
  const height = ROW * items.length;

  // The travelled part runs to the furthest station touched, not to the
  // last unbroken one. Somebody who reads the third page first has still
  // got somewhere, and a line that refuses to acknowledge it is sulking.
  let furthest = 0;
  items.forEach((item, i) => {
    if (progressOf(item, store).started) furthest = i + 1;
  });

  return (
    <div className={styles.leg}>
      <h3 className={styles.legTitle}>
        {group.title}
        {group.note && <span className={styles.legNote}>{group.note}</span>}
      </h3>

      <div className={styles.route}>
        <svg
          className={styles.track}
          width={LANE}
          height={height}
          viewBox={`0 0 ${LANE} ${height}`}
          aria-hidden="true"
          focusable="false">
          <path className={styles.ahead} d={trackPath(items.length)} />
          {furthest > 0 && (
            <path
              className={styles.behind}
              d={trackPath(items.length, furthest)}
            />
          )}
        </svg>

        <ol className={styles.stations}>
          {items.map((item, i) => (
            <Station
              key={item.id || item.group}
              item={item}
              index={i}
              store={store}
            />
          ))}
        </ol>
      </div>
    </div>
  );
}

/** Lanes that live in another tab. Off the route, because they are. */
function Aside({ group, store }) {
  return (
    <div className={styles.aside}>
      <h3 className={styles.legTitle}>
        {group.title}
        {group.note && <span className={styles.legNote}>{group.note}</span>}
      </h3>

      <div className={styles.asideCards}>
        {group.items.map((item) => {
          const { done, total } = progressOf(item, store);
          return (
            <Link
              key={item.group}
              className={styles.asideCard}
              to={item.href}
              style={{ '--accent': item.accent }}>
              <span className={styles.label}>{item.label}</span>
              <span className={styles.meta}>
                {done} of {total} read
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

export default function SectionRoute({ title, groups, timeGroups = [] }) {
  const { store } = useProgress();

  // Only shown once there is some: "0m" beside a heading is a reproach,
  // not a statistic.
  const seconds = sectionSeconds(store, timeGroups);
  const readingTime = seconds ? formatDuration(seconds) : null;

  return (
    <section className={styles.section}>
      <p className={styles.sectionTitle}>
        <span className={styles.rule} aria-hidden="true" />
        {title}
        {readingTime && (
          <span className={styles.sectionMeta}>{readingTime}</span>
        )}
      </p>

      {groups.map((group) =>
        group.offRoute ? (
          <Aside key={group.title} group={group} store={store} />
        ) : (
          <Leg key={group.title} group={group} store={store} />
        )
      )}
    </section>
  );
}
