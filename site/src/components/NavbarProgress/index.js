/**
 * The Progress button, with where you left off behind a hover.
 *
 * It was a plain link to the dashboard sitting between two controls that
 * both opened something, which made it the one button in the row that said
 * nothing until you had already left the page you were on.
 *
 * What it says now is the one thing the dashboard is bad at. The dashboard
 * is a summary: counts, a gauge, a year. Good for "how am I doing", useless
 * for "what now". And "what now" is the question that ends a session. A
 * reader coming back on a Tuesday lands on the homepage, sees four maps and
 * thirty four blocks, cannot remember which question they stopped on, and
 * the cost of finding out is higher than the cost of closing the tab.
 *
 * So the panel answers it from any page on the site, in one click. The rule
 * for which page is next lives in lib/resume.js, with its reasoning.
 *
 * A click still goes to the dashboard, same as before and same as every
 * other control in this row. The panel is the extra, not the replacement:
 * hovering a navbar item should never be the only way to reach something.
 */

import React, { useEffect, useState } from 'react';
import Link from '@docusaurus/Link';
import manifest from '@site/src/data/contentManifest.json';
import useProgress from '@site/src/hooks/useProgress';
import useSession from '@site/src/hooks/useSession';
import { summarise } from '@site/src/lib/progressStore';
import { resumeFor } from '@site/src/lib/resume';
import { minutesFor } from '@site/src/lib/topics';
import styles from './styles.module.css';

/** Yesterday, Today, or the date, for the line under the last page read. */
function whenRead(iso) {
  if (!iso) return '';
  const then = new Date(iso);
  if (Number.isNaN(then.getTime())) return '';

  const midnight = (date) =>
    new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const days = Math.round((midnight(new Date()) - midnight(then)) / 86400000);

  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 7) return `${days} days ago`;
  return then.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export default function NavbarProgress({ mobile }) {
  const { ready, store } = useProgress();
  const { canSave } = useSession();

  // Read after mount only. whenRead compares against the current date, and a
  // prerendered page would bake the build date into "yesterday".
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // In the drawer this is a plain row to the dashboard, like the rest of the
  // menu. A hover panel has no meaning on a phone, and the homepage already
  // carries a Progress button of its own there.
  //
  // The li and the class are what the theme's own mobile item renders, and
  // this has to match it by hand: a custom type is handed `mobile` and left
  // to draw itself, so nothing wraps this for us. Without the li it is an
  // anchor loose in a <ul>.
  if (mobile) {
    return (
      <li className="menu__list-item">
        <Link to="/progress" className="menu__link">
          Progress
        </Link>
      </li>
    );
  }

  const trigger = (
    <Link
      to="/progress"
      className={`csf-nav-item csf-tip ${styles.trigger}`}
      data-csf-tip="Everything you have read, your rank, and your reading history">
      Progress
    </Link>
  );

  // Without an account there is no history to resume from, so the button
  // stays exactly what it was. Same while the store is still loading: a
  // panel that says "start at Arrays & Hashing" and then corrects itself to
  // question 94 a moment later is worse than one that waits.
  if (!ready || !canSave || !mounted) {
    return (
      <div className={`csf-navbar-progress ${styles.wrapper}`}>{trigger}</div>
    );
  }

  const { last, lastAt, next, nextBlock, carryOn, allDone } = resumeFor(store);
  const summary = summarise(store, manifest);

  return (
    <div className={`csf-navbar-progress ${styles.wrapper}`}>
      {trigger}

      <div className={styles.panel} role="group" aria-label="Where you left off">
        {last && (
          <div className={styles.section}>
            <span className={styles.kicker}>Last finished</span>
            <Link to={last.url} className={styles.lastRow}>
              <span className={styles.lastTitle}>{last.title}</span>
              <span className={styles.lastWhen}>{whenRead(lastAt)}</span>
            </Link>
          </div>
        )}

        {allDone ? (
          <div className={styles.section}>
            <span className={styles.kicker}>Every page</span>
            <p className={styles.done}>
              All {manifest.totalPages} of them. There is nothing left here to
              hand you.
            </p>
          </div>
        ) : (
          <div className={styles.section}>
            <span className={styles.kicker}>
              {carryOn ? 'Carry on' : last ? 'Start next' : 'Start here'}
            </span>
            <Link to={next.url} className={styles.nextRow}>
              {/* An arrow, not a play triangle: this opens a page, it does
                  not start anything running. */}
              <svg
                className={styles.arrow}
                viewBox="0 0 16 16"
                aria-hidden="true">
                <path
                  d="M3 8h9M8.5 4.5L12 8l-3.5 3.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span className={styles.nextBody}>
                <span className={styles.nextTitle}>{next.title}</span>
                {/* The separators hold a comma each. A screen reader gets
                    "Two Pointers, 3 min, easy" rather than the three facts
                    run together, which is what an aria-hidden dot with no
                    text of its own leaves behind. */}
                <span className={styles.nextMeta}>
                  {nextBlock.label}
                  <span className={styles.dot}>,</span>
                  {minutesFor(next.words)} min
                  <span className={styles.dot}>,</span>
                  <span data-band={next.difficulty}>{next.difficulty}</span>
                </span>
              </span>
            </Link>
          </div>
        )}

        <div className={styles.foot}>
          <span className={styles.tally}>
            {summary.completedPages} of {manifest.totalPages} done
          </span>
          {!allDone && (
            <Link to={nextBlock.url} className={styles.footLink}>
              The rest of {nextBlock.label}
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
