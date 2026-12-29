/**
 * What you have done, across the top of a phone screen. Nothing to press.
 *
 * The site splits the two ends of a phone by what a finger does with them:
 * the bottom holds the places you go, and the top holds the numbers you
 * look at. Nothing appears in both, which is the rule that settled a run of
 * duplication: a Progress pill in the bar and a Progress tab below it, an
 * avatar at both ends, a level that was in neither.
 *
 * This is the looking half, and it is built out of the laptop's own parts.
 * The first version was a flat row of marks and numbers invented for the
 * phone, and next to the rest of the site it read as somebody else's work.
 * It is now the same card as the standing panel on a wide screen, with the
 * same corner, the same hairline, the same fill and the same two type
 * sizes, divided into five cells.
 *
 * Five, because rank and level are two facts and sharing one cell made the
 * rank name and the level number look like one phrase. Each cell is its
 * mark above its number rather than beside it, which is what buys the
 * numbers their full size back at 375 pixels.
 *
 * Not on a lesson page. Rank and days active are things to glance at
 * between pieces of work, not while reading one, and a reader who has
 * opened a problem has committed to the problem: there the 54 pixels are
 * better spent on the problem. The figures are a scroll away at the top of
 * the page they came from.
 *
 * Below the drawer breakpoint only. Above it these live in the navbar,
 * which has the room.
 */

import React, { useEffect } from 'react';
import { useLocation } from '@docusaurus/router';
import manifest from '@site/src/data/contentManifest.json';
import useProgress from '@site/src/hooks/useProgress';
import useSession from '@site/src/hooks/useSession';
import RankInsignia from '@site/src/components/RankInsignia';
import { levelFromSeconds } from '@site/src/lib/levels';
import { activityStats, secondsOn, summarise, today } from '@site/src/lib/progressStore';
import { rankProgress } from '@site/src/lib/ranks';
import { formatDuration } from '@site/src/lib/timeTracker';
import styles from './styles.module.css';

/* Two chevrons, which is what a rank badge stacks to say the same thing.
   The level is earned by time rather than by pages, so it gets a mark of
   its own rather than sharing the rank's insignia. */
function LevelMark() {
  return (
    <svg className={styles.mark} viewBox="0 0 16 16" aria-hidden="true">
      <path d="M3.4 8.6 8 4.2l4.6 4.4M3.4 12.2 8 7.8l4.6 4.4" />
    </svg>
  );
}

function BookMark() {
  return (
    <svg className={styles.mark} viewBox="0 0 16 16" aria-hidden="true">
      <path d="M2.5 3.2c1.9-.7 3.7-.7 5.5.5 1.8-1.2 3.6-1.2 5.5-.5v9c-1.9-.7-3.7-.7-5.5.5-1.8-1.2-3.6-1.2-5.5-.5Z" />
      <path d="M8 3.7v9" />
    </svg>
  );
}

function ClockMark() {
  return (
    <svg className={styles.mark} viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="8" r="5.6" />
      <path d="M8 4.6V8l2.3 1.6" />
    </svg>
  );
}

/* A calendar rather than a flame. These are the days you read at all, not a
   run of them without a gap, and a flame would promise a streak the number
   does not keep. */
function DaysMark() {
  return (
    <svg className={styles.mark} viewBox="0 0 16 16" aria-hidden="true">
      <rect x="2.4" y="3.4" width="11.2" height="10.2" rx="2" />
      <path d="M2.4 6.6h11.2M5.6 2.4v2M10.4 2.4v2" />
    </svg>
  );
}

export default function TopStatus() {
  const { ready, store } = useProgress();
  const { canSave } = useSession();
  const { pathname } = useLocation();

  // Every lesson on this site lives under /docs. Matched on the path rather
  // than on the manifest because a doc page that the manifest has never
  // heard of is still a page somebody is reading.
  const onLesson = pathname.startsWith('/docs/');
  const show = ready && canSave && !onLesson;
  const gone = onLesson || (ready && !canSave);

  // The homepage stands one screen tall by subtracting this row, the navbar
  // and the bottom bar from the viewport, so on the pages and for the
  // readers where the row is not drawn the subtraction has to stop. Without
  // this the page comes up 54 pixels short of a screen and the legal links
  // peek into the bottom of it, which is the whole reason that calculation
  // exists. Written on the root as an inline value so it wins over the
  // stylesheet at any width, and removed rather than set back, so the
  // media query stays the one place the number is kept.
  useEffect(() => {
    const root = document.documentElement;
    if (gone) {
      root.style.setProperty('--csf-top-status', '0px');
    } else {
      root.style.removeProperty('--csf-top-status');
    }
    return () => root.style.removeProperty('--csf-top-status');
  }, [gone]);

  if (onLesson) return null;

  // Three states, not two, and the third is why the height is handled the
  // way it is. While the store is still loading nobody knows whether there
  // is anything to say, so the row holds its height rather than appearing
  // under somebody's thumb a moment later. Once it is known that there is
  // nothing to say, which is to say nobody is signed in, the row collapses
  // instead of sitting there empty on every page for ever. That puts the
  // one layout shift on the reader with no numbers to lose.
  if (ready && !canSave) return null;

  if (!show) {
    return <div className={`csf-top-status ${styles.strip}`} data-ready="false" />;
  }

  const summary = summarise(store, manifest);
  const stats = activityStats(store);
  const level = levelFromSeconds(stats.totalSeconds);
  const ladder = rankProgress(summary.completedPoints);
  const todaySeconds = secondsOn(store, today());

  return (
    <div className={`csf-top-status ${styles.strip}`} data-ready="true">
      <div className={styles.card}>
        <span className={`${styles.cell} ${styles.rankCell}`}>
          <RankInsignia rank={ladder.rank} size={15} />
          <span className={styles.sr}>Rank</span>
          <b className={styles.rank} style={{ color: ladder.rank.color }}>
            {ladder.rank.name}
          </b>
        </span>

        <span className={styles.cell}>
          <LevelMark />
          <span className={styles.sr}>Level</span>
          <b className={styles.value}>Lv {level.level}</b>
        </span>

        <span className={styles.cell}>
          <BookMark />
          <span className={styles.sr}>Read in total</span>
          <b className={styles.value}>{formatDuration(stats.totalSeconds)}</b>
        </span>

        {/* The one figure here that can climb while somebody is looking at
            it, so it is the one that carries a sign and a colour. On a day
            with nothing on it there is no gain to announce, so the plus
            waits until there is something after it. */}
        <span className={styles.cell}>
          <ClockMark />
          <span className={styles.sr}>Read today</span>
          <b className={`${styles.value}${todaySeconds > 0 ? ` ${styles.today}` : ''}`}>
            {todaySeconds > 0 ? '+' : ''}
            {formatDuration(todaySeconds)}
          </b>
        </span>

        <span className={styles.cell}>
          <DaysMark />
          <span className={styles.sr}>Days active</span>
          <b className={styles.value}>{stats.activeDays}d</b>
        </span>
      </div>
    </div>
  );
}
