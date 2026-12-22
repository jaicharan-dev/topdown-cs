/**
 * The whole rank ladder as one horizontal bar.
 *
 * It used to be a list of eight rows under the profile, which spent a column
 * of the page saying what the next seven ranks are called. As a bar it is one
 * line: the filled part is how far along the reader is, and where they stand
 * is a position rather than a row to find.
 *
 * It carried a strip of family names under the bar until the rail arrived.
 * Fifteen ranks will not fit as fifteen words across this, so the strip had
 * to group them into eight families, which meant the numbered steps could
 * not be named at all. RankRail names all fifteen and shows their badges, so
 * the strip was saying less than the thing beside it and has gone. What is
 * left here is the one job a bar does better than a list: where you are
 * between two ranks, as a distance.
 *
 * Segments are equal width rather than proportional to their point costs. The
 * later ranks are worth hundreds of points more than the early ones, so a
 * proportional bar would squash the first four into the left edge, and those
 * are the ones a new reader is actually travelling through.
 */

import React from 'react';
import { RANKS, rankProgress } from '@site/src/lib/ranks';
import RankInsignia from '@site/src/components/RankInsignia';
import styles from './styles.module.css';

export default function RankLadder({ points }) {
  const ladder = rankProgress(points);
  const index = ladder.rank.index;

  // How far across the whole bar: completed segments, plus progress through
  // the current one.
  const segment = 100 / RANKS.length;
  const filled = Math.min(
    100,
    index * segment + (ladder.next ? (ladder.percent / 100) * segment : segment)
  );

  return (
    <div className={styles.wrapper}>
      <div className={styles.head}>
        <RankInsignia rank={ladder.rank} size={26} lit />
        <span className={styles.current} style={{ color: ladder.rank.color }}>
          {ladder.rank.name}
        </span>
        <span className={styles.meta}>
          {ladder.next
            ? `${ladder.pointsNeeded} pt to ${ladder.next.name}`
            : 'Top rank reached'}
        </span>
      </div>

      <div className={styles.track}>
        <div
          className={`${styles.fill}${filled > 0 ? ' csf-sheen' : ''}`}
          /* color as well as background, so the glow rule can read
             currentColor and follow the rank's own metal. */
          style={{
            width: `${filled}%`,
            background: ladder.rank.color,
            color: ladder.rank.color,
          }}
        />
        {/* A divider at every rank boundary, so the bar reads as fifteen
            steps rather than as one continuous slide. */}
        {RANKS.slice(1).map((rank, i) => (
          <span
            key={rank.name}
            className={styles.notch}
            style={{ left: `${(i + 1) * segment}%` }}
          />
        ))}
      </div>
    </div>
  );
}
