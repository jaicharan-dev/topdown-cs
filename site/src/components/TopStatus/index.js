/**
 * What you have done, across the top of a phone screen. Nothing to press.
 *
 * The site now splits the two ends of a phone by what a finger does with
 * them: the bottom holds the places you go, and the top holds the numbers
 * you look at. Nothing appears in both, which is the rule that settled a
 * run of duplication: a Progress pill in the bar and a Progress tab below
 * it, an avatar at both ends, a level that was in neither.
 *
 * This is the looking half. Level, rank, time read, time today and days
 * active, as a mark and a number each. No labels, because at 375 pixels a
 * word costs more than the mark it would explain, and no links, because the
 * moment one of these goes somewhere it is the Progress tab said twice.
 *
 * It is the row that MobileBar used to be, and removing that row was half
 * a mistake. The half that was navigation really was redundant once the
 * bottom bar existed. The half that was status was not redundant at all,
 * and taking it out took the reader's rank off the phone entirely.
 *
 * Below the drawer breakpoint only. Above it these live in the navbar,
 * which has the room.
 */

import React from 'react';
import manifest from '@site/src/data/contentManifest.json';
import useProgress from '@site/src/hooks/useProgress';
import useSession from '@site/src/hooks/useSession';
import RankInsignia from '@site/src/components/RankInsignia';
import { levelFromSeconds } from '@site/src/lib/levels';
import { activityStats, secondsOn, summarise, today } from '@site/src/lib/progressStore';
import { rankProgress } from '@site/src/lib/ranks';
import { formatDuration } from '@site/src/lib/timeTracker';
import styles from './styles.module.css';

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

  const show = ready && canSave;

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
      <span className={styles.item}>
        <RankInsignia rank={ladder.rank} size={14} />
        <span className={styles.sr}>Rank</span>
        <b className={styles.rank} style={{ color: ladder.rank.color }}>
          {ladder.rank.name}
        </b>
        <span className={styles.sr}>, level</span>
        <b className={styles.value}>Lv {level.level}</b>
      </span>

      <span className={styles.item}>
        <BookMark />
        <span className={styles.sr}>Read in total</span>
        <b className={styles.value}>{formatDuration(stats.totalSeconds)}</b>
      </span>

      <span className={styles.item}>
        <ClockMark />
        <span className={styles.sr}>Read today</span>
        <b className={styles.value}>{formatDuration(todaySeconds)}</b>
      </span>

      <span className={styles.item}>
        <DaysMark />
        <span className={styles.sr}>Days active</span>
        <b className={styles.value}>{stats.activeDays}d</b>
      </span>
    </div>
  );
}
