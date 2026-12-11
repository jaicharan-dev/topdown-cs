/**
 * A section as a route: stations along a track, rather than a list.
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
 * way" without the arrows claiming a prerequisite, which is the honest
 * version of what a flowchart was pretending to say.
 *
 * ---- Why the cards say almost nothing ----
 *
 * The previous version put a sentence of hook, a difficulty, a time, five
 * pips and a next-checkpoint line on every card. Six of those at once is a
 * wall, and the reader is choosing between six things rather than reading
 * about one. A station is a name and a line of small print; the detail is
 * one click away on the page itself.
 *
 * ---- How the track is drawn ----
 *
 * One SVG per leg, `viewBox="0 0 100 height"` with `preserveAspectRatio`
 * off, so x is a percentage of the width and y is pixels. That means the
 * curve bulges wider on a wide screen and narrower on a phone, with no
 * measuring, no ResizeObserver and nothing that has to wait for layout: it
 * is correct in the server-rendered HTML. `vector-effect` keeps the stroke
 * one width while the rest of it stretches.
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

/** One station's vertical slice, in pixels. The CSS agrees with this. */
const ROW = 104;

/** How far the track leans off centre, as a percentage of the width. */
const LEAN = 13;
const MID = 50;

const minutes = (words) => Math.max(1, Math.round(words / WORDS_PER_MINUTE));

/** Where station i sits across the track, as a percentage of the width. */
const stationX = (i) => (i % 2 === 0 ? MID - LEAN : MID + LEAN);
const stationY = (i) => ROW * i + ROW / 2;

/**
 * The phone's track is a strip down the left edge rather than a line down
 * the middle, because alternating sides at 375px leaves about 140 pixels
 * either side, which is not a card.
 *
 * It needs its own svg: the wide one measures x in percentages, and "22
 * pixels from the left" is not a percentage of anything. This one is 44
 * pixels wide with x in pixels, and keeps a small wiggle so it still reads
 * as a road rather than a rule.
 */
const NARROW_W = 44;
const narrowX = (i) => (i % 2 === 0 ? 18 : 26);

/**
 * A smooth line through the stations.
 *
 * Control points are directly above and below each station, so every
 * station is met head on and the bends between them are even. `upto` draws
 * a shorter version of the same line for the part already travelled.
 */
function trackPath(count, upto = count, xOf = stationX) {
  const n = Math.min(count, Math.max(0, upto));
  if (n <= 0) return '';

  const parts = [`M ${xOf(0)} 0`];
  for (let i = 0; i < n; i += 1) {
    const y = stationY(i);
    const x = xOf(i);
    const prevY = i === 0 ? 0 : stationY(i - 1);
    const prevX = i === 0 ? x : xOf(i - 1);
    const bend = (y - prevY) / 2;
    parts.push(`C ${prevX} ${prevY + bend} ${x} ${y - bend} ${x} ${y}`);
  }

  // A short tail past the last station, so the line reads as a road that
  // continues rather than one that stops dead at the final dot.
  if (n === count) {
    const lastY = stationY(count - 1);
    parts.push(`L ${xOf(count - 1)} ${lastY + ROW / 2}`);
  }
  return parts.join(' ');
}

/** How far along the route somebody has got. */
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
  return { done: ticked, total: marks, started: ticked > 0 || finished, finished, page };
}

function Station({ item, index, store }) {
  const { done, total, started, finished, page } = progressOf(item, store);
  if (!page) return null;

  const side = index % 2 === 0 ? 'right' : 'left';
  const state = finished ? 'done' : started ? 'started' : 'new';

  return (
    <div
      className={styles.station}
      data-side={side}
      data-state={state}
      style={{
        '--station-accent': item.accent,
        top: `${ROW * index}px`,
        '--station-x': `${stationX(index)}%`,
      }}>
      <span className={styles.dot} aria-hidden="true">
        {finished ? '' : index + 1}
      </span>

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
    </div>
  );
}

/** A leg of the route: a heading, a track, and the stations on it. */
function Leg({ group, store, offset }) {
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

      <div className={styles.stations} style={{ height: `${height}px` }}>
        {/* Both are rendered and the stylesheet picks one. The choice
            depends on the width, which is not known until after the first
            paint, and a track that appears a frame late on the page's
            main element is worse than one unused svg. */}
        <svg
          className={styles.track}
          viewBox={`0 0 100 ${height}`}
          preserveAspectRatio="none"
          aria-hidden="true"
          focusable="false">
          <path
            className={styles.trackLine}
            d={trackPath(items.length)}
            vectorEffect="non-scaling-stroke"
          />
          {furthest > 0 && (
            <path
              className={styles.trackDone}
              d={trackPath(items.length, furthest)}
              vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>

        <svg
          className={styles.trackNarrow}
          viewBox={`0 0 ${NARROW_W} ${height}`}
          aria-hidden="true"
          focusable="false">
          <path
            className={styles.trackLine}
            d={trackPath(items.length, items.length, narrowX)}
          />
          {furthest > 0 && (
            <path
              className={styles.trackDone}
              d={trackPath(items.length, furthest, narrowX)}
            />
          )}
        </svg>

        {items.map((item, i) => (
          <Station
            key={item.id || item.group}
            item={item}
            index={i}
            store={store}
          />
        ))}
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
              style={{ '--station-accent': item.accent }}>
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
    <section className={styles.route}>
      <p className={styles.routeTitle}>
        <span className={styles.rule} aria-hidden="true" />
        {title}
        {readingTime && <span className={styles.routeMeta}>{readingTime}</span>}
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
