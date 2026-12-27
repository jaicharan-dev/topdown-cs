/**
 * Twelve months of activity as one horizontal strip.
 *
 * Replaces the unbroken grid of weeks, which showed whatever happened to fit
 * and labelled whatever happened to have room. Here each month is its own
 * block with a gap and its own label, so a reader can find April without
 * counting columns.
 *
 * `endDay` arrives as a prop and is never read from the clock here. This is a
 * prerendered site: a component that calls new Date() while rendering stamps
 * the server's build date into the markup and the browser's date into the
 * first client render, and React finds two different trees.
 *
 * The readout under the pointer is ours rather than the browser's `title`.
 * A native tooltip waits about a second before it appears, cannot be styled
 * to match anything, and does not exist at all on a phone, which is most of
 * the people looking at this.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { buildYearHeatmap, describeDay, describeYear } from '@site/src/lib/heatmap';
import styles from './styles.module.css';

const WEEKDAY_ROWS = [
  { row: 1, label: 'Mon' },
  { row: 3, label: 'Wed' },
  { row: 5, label: 'Fri' },
];

/** Room a readout needs above a square before it has to go underneath. */
const ABOVE_CLEARANCE = 34;

/** The gap between a square and its readout, either way up. */
const READOUT_GAP = 8;

export default function YearHeatmap({ activity, endDay, compact = false }) {
  const grid = buildYearHeatmap(activity, endDay);

  const plate = useRef(null);

  // Which square the readout is for, rather than the readout's text: the
  // pointer crosses the same square many times and rebuilding the string
  // on every pixel of travel is work nobody asked for.
  const showing = useRef(null);
  const [note, setNote] = useState(null);

  // Day to cell, so a pointer event can look up what it is over without
  // walking the months. Rebuilt only when the grid itself changes.
  const cells = useMemo(() => {
    const map = new Map();
    for (const month of grid.months) {
      for (const week of month.weeks) {
        for (const cell of week) if (cell) map.set(cell.day, cell);
      }
    }
    return map;
  }, [grid]);

  const hide = useCallback(() => {
    showing.current = null;
    setNote(null);
  }, []);

  const point = useCallback(
    (target, force) => {
      const square = target && target.closest && target.closest('[data-day]');
      const day = square ? square.dataset.day : null;

      // Nothing to do while the pointer travels inside one square, which is
      // most of the events this handler will ever see.
      if (!force && day === showing.current) return;
      showing.current = day;

      const cell = day ? cells.get(day) : null;
      if (!cell || !plate.current) {
        setNote(null);
        return;
      }

      const box = square.getBoundingClientRect();
      const frame = plate.current.getBoundingClientRect();
      const top = box.top - frame.top;

      // The top row has the year label above it and little else, so a
      // readout over the first few days would sit off the top of the card.
      const below = top < ABOVE_CLEARANCE;

      setNote({
        text: describeDay(cell),
        x: box.left - frame.left + box.width / 2,
        y: below ? top + box.height + READOUT_GAP : top - READOUT_GAP,
        below,
      });
    },
    [cells]
  );

  // A pointer leaving the strip takes the readout with it, which covers
  // every mouse. It does not cover a finger: a tap has nothing to leave,
  // so without this the readout would sit there for the rest of the
  // visit. Only listening while something is actually shown, rather than
  // keeping a document handler alive for a panel most readers never open.
  useEffect(() => {
    if (!note) return undefined;

    const dismiss = (event) => {
      if (plate.current && !plate.current.contains(event.target)) hide();
    };

    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [note, hide]);

  // Before the day is known there is nothing honest to draw, and an empty
  // strip of the right height stops the page jumping when it arrives.
  if (!grid.months.length) {
    return <div className={styles.placeholder} aria-hidden="true" />;
  }

  return (
    <div className={styles.wrapper} data-compact={compact ? 'true' : 'false'}>
      <div
        className={styles.plate}
        ref={plate}
        onPointerMove={(event) => point(event.target, false)}
        onPointerLeave={hide}
        /* A tap, for every device that has no pointer to hover with. The
           same handler forced through, because on touch the pointer never
           moved and the square under it has not changed. */
        onClick={(event) => point(event.target, true)}>
        <div className={styles.scroll}>
          <div
            className={styles.strip}
            role="img"
            aria-label={describeYear(grid)}>
            {/* Three labels, not seven: at this square size the rest collide. */}
            <div className={styles.weekdays} aria-hidden="true">
              {WEEKDAY_ROWS.map(({ row, label }) => (
                <span
                  key={label}
                  className={styles.weekday}
                  style={{ gridRow: row + 1 }}>
                  {label}
                </span>
              ))}
            </div>

            {grid.months.map((month, monthIndex) => (
              <div
                key={month.key}
                className={styles.month}
                /* Its place in the strip, which is all the stylesheet needs
                   to work out when this column should arrive. */
                style={{ '--month-index': monthIndex }}>
                {/* The year sits above its own run of months. Hung off the
                    first month of each year rather than drawn as a separate
                    row, so it cannot drift out of step with the columns it
                    is labelling. */}
                <div className={styles.yearLabel}>
                  {month.startsYear ? month.year : ''}
                </div>
                <div className={styles.weeks}>
                  {month.weeks.map((week, index) => (
                    <div key={index} className={styles.week}>
                      {week.map((cell, row) =>
                        cell ? (
                          <div
                            key={cell.day}
                            className={styles.cell}
                            data-day={cell.day}
                            data-level={cell.level}
                            data-future={cell.future ? 'true' : 'false'}
                          />
                        ) : (
                          // Days outside this month are a gap, not an empty
                          // day: a square for 31 June would be a lie.
                          <div key={`pad-${index}-${row}`} className={styles.pad} />
                        )
                      )}
                    </div>
                  ))}
                </div>
                <div className={styles.monthLabel}>{month.label}</div>
              </div>
            ))}
          </div>
        </div>

        {/* One band for the whole strip rather than an animation per square.
            Three hundred and sixty-five of those is three hundred and sixty
            five composited layers, which is how you drop frames on a cheap
            phone for the sake of a flourish. The blend mode is what makes it
            land on the days that have something in them: it lifts a colour
            in proportion to how bright it already is, so an empty square
            barely moves and a full one catches the light. */}
        <div className={styles.sweep} aria-hidden="true">
          <span />
        </div>

        {note && (
          <div
            className={styles.readout}
            data-below={note.below ? 'true' : 'false'}
            style={{ '--x': `${note.x}px`, '--y': `${note.y}px` }}
            aria-hidden="true">
            {note.text}
          </div>
        )}
      </div>

      <div className={styles.footer}>
        <div className={styles.legend} aria-hidden="true">
          <span>Less</span>
          {[0, 1, 2, 3, 4].map((level) => (
            <span key={level} className={styles.cell} data-level={level} />
          ))}
          <span>More</span>
        </div>
      </div>

    </div>
  );
}
