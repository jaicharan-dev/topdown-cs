/**
 * Completion as one gauge, split by difficulty.
 *
 * Not a closed circle: it is cut open at the foot and sweeps a little more
 * than half the way round, so it reads as a dial with a start and an end
 * rather than as a loop. The line is thin and the caps are square, which
 * is what lets three bands of colour sit next to each other and still look
 * like three bands.
 *
 * Three arcs round a single circle rather than three separate bars, because
 * the thing worth seeing at a glance is how much of the whole is done; the
 * split into easy, medium and hard is the second question and gets the
 * second reading.
 *
 * Each difficulty owns a fixed share of the circle, sized by how many pages
 * it has, and fills its own share. That keeps the ring honest: a reader who
 * finishes every easy page has not filled the circle, because easy pages are
 * not the whole site.
 */

import React from 'react';
import styles from './styles.module.css';
import useCountUp from '@site/src/hooks/useCountUp';

const SIZE = 132;
const STROKE = 5;
const RADIUS = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/**
 * How much of the circle the gauge uses, in degrees. More than half, so it
 * still reads as mostly-a-circle, with the remaining 120 left open at the
 * bottom where the figure in the middle wants the room anyway.
 */
const SWEEP = 240;
const ARC = CIRCUMFERENCE * (SWEEP / 360);

/** A gap between arcs, so two full neighbours do not read as one. */
const GAP = 5;

/* One token per difficulty rather than a hex here, so the gauge, the
   history rows and the block list's filters cannot drift apart. */
const BANDS = [
  { key: 'easy', label: 'Easy', color: 'var(--csf-gauge-easy)' },
  { key: 'medium', label: 'Med.', color: 'var(--csf-gauge-medium)' },
  { key: 'hard', label: 'Hard', color: 'var(--csf-gauge-hard)' },
];

export default function DifficultyRing({ breakdown, done, total }) {
  /* The figure in the middle counts up to itself once, when the store
     first has a number to show. The arcs do not move with it: they are
     drawn at their resting length and sweep only on hover, so the two
     are never animating against each other. */
  const shownDone = useCountUp(done);

  const grandTotal = BANDS.reduce(
    (sum, band) => sum + (breakdown[band.key]?.total || 0),
    0
  );

  // Where each band starts, walking the circle once.
  let offset = 0;
  const arcs = BANDS.map((band) => {
    const entry = breakdown[band.key] || { done: 0, total: 0 };
    const share = grandTotal ? entry.total / grandTotal : 0;
    const span = Math.max(0, ARC * share - GAP);
    const filled = entry.total ? (entry.done / entry.total) * span : 0;
    const arc = { ...band, ...entry, start: offset, span, filled };
    offset += ARC * share;
    return arc;
  });

  return (
    <div className={styles.wrapper}>
      {/* --circ is the full circumference, which the hover sweep needs as
          its starting dash and cannot work out for itself. */}
      <div className={styles.ringBox} style={{ '--circ': CIRCUMFERENCE }}>
        <svg
          className={styles.ring}
          viewBox={`0 0 ${SIZE} ${SIZE}`}
          role="img"
          aria-label={`${done} of ${total} pages complete`}>
          {/* A bare circle starts at three o'clock. -90 moves that to the
              top, and the half-sweep further back swings the whole run so
              the opening lands squarely at the bottom instead of off to
              one side. */}
          <g transform={`rotate(${-90 - SWEEP / 2} ${SIZE / 2} ${SIZE / 2})`}>
            {arcs.map((arc, i) => (
              <React.Fragment key={arc.key}>
                <circle
                  className={styles.track}
                  cx={SIZE / 2}
                  cy={SIZE / 2}
                  r={RADIUS}
                  strokeWidth={STROKE}
                  strokeDasharray={`${arc.span} ${CIRCUMFERENCE - arc.span}`}
                  strokeDashoffset={-arc.start}
                  style={{ stroke: arc.color, '--i': i }}
                />
                {arc.filled > 0 && (
                  <circle
                    className={styles.fill}
                    cx={SIZE / 2}
                    cy={SIZE / 2}
                    r={RADIUS}
                    strokeWidth={STROKE}
                    strokeDasharray={`${arc.filled} ${
                      CIRCUMFERENCE - arc.filled
                    }`}
                    strokeDashoffset={-arc.start}
                    /* --i staggers the sweep, so the three bands draw in
                       the order they are read rather than all at once.
                       color as well as stroke, so the glow filter can read
                       currentColor and halo in the band's own hue. */
                    style={{ stroke: arc.color, color: arc.color, '--i': i }}
                  />
                )}
              </React.Fragment>
            ))}
          </g>
        </svg>

        <div className={styles.centre}>
          <div className={styles.done}>{shownDone}</div>
          <div className={styles.of}>/{total}</div>
          <div className={styles.word}>done</div>
        </div>
      </div>

      <ul className={styles.legend}>
        {arcs.map((arc) => (
          <li key={arc.key} className={styles.legendRow}>
            <span
              className={styles.legendLabel}
              /* The label is 11px text, not a glowing arc, so it takes the
                 readable stop rather than the deep one the ring uses. */
              style={{ color: `var(--csf-${arc.key})` }}>
              {arc.label}
            </span>
            <span className={styles.legendCount}>
              {arc.done}
              <span className={styles.legendOf}>/{arc.total}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
