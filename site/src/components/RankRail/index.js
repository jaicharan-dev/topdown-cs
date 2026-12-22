/**
 * The whole ladder, stood on its end.
 *
 * The horizontal ladder can show one badge, the one you hold. With fifteen
 * ranks it cannot even show fifteen names, so it groups them into eight
 * families and the numbered steps vanish. That is the wrong trade for the
 * thing the ranks are for: the badges are the reward, and a reward nobody
 * sees is not one.
 *
 * Vertical fixes it because the page had the room all along. The content
 * column is capped at 880px, so on a 1600px screen there are nearly 400
 * pixels of dead gutter down each side. A 200px rail parked in the right
 * one costs the page nothing.
 *
 * The spine is the part worth explaining. A two tone line, lit to here and
 * dark after, says only how far along you are, which the bar already said.
 * So instead it runs a gradient through the real metals of the ranks you
 * have passed: graphite into steel into bronze, copper, silver, gold,
 * sapphire. It stops dead at the rank you hold. You can read your whole
 * history off the line without reading a single word, and the colour is
 * not decoration, it is the same eight metals the badges are cast in.
 */
import React from 'react';
import { METALS, RANKS, rankFor } from '@site/src/lib/ranks';
import RankInsignia from '@site/src/components/RankInsignia';
import styles from './styles.module.css';

/**
 * The spine's fill, as a CSS gradient.
 *
 * One stop per rank reached, each at that rank's own position on the line
 * and in that rank's metal, then a hard pair of stops at the current
 * position so the track goes dark with no fade. A fade would read as
 * "nearly there" at every rank, which is a lie at fourteen of them.
 */
function spineFor(index) {
  const last = RANKS.length - 1;
  const stops = RANKS.slice(0, index + 1).map((rank, i) => {
    const at = ((i / last) * 100).toFixed(2);
    return `${METALS[rank.metal].stops[1]} ${at}%`;
  });
  const here = ((index / last) * 100).toFixed(2);
  stops.push(`var(--csf-rail-track) ${here}%`, 'var(--csf-rail-track) 100%');
  return `linear-gradient(180deg, ${stops.join(', ')})`;
}

export default function RankRail({ points }) {
  const current = rankFor(points);
  const index = current.index;

  return (
    <aside className={styles.rail} aria-label="Rank ladder">
      <div className={styles.head}>
        <span className={styles.headLabel}>Rank</span>
        <span className={styles.headLabel}>pt</span>
      </div>

      <ol className={styles.list}>
        <span
          className={styles.spine}
          aria-hidden="true"
          style={{ backgroundImage: spineFor(index) }}
        />

        {RANKS.map((rank, i) => {
          const past = i < index;
          const now = i === index;
          return (
            <li
              key={rank.name}
              className={styles.item}
              data-state={now ? 'current' : past ? 'past' : 'future'}
              aria-current={now ? 'step' : undefined}>
              {/* The node is the marker. A rank you hold gets a disc in its
                  own metal with a dark ring punching it out of the line; a
                  rank you passed gets a small dot in its metal; a rank
                  ahead gets a tick barely there. */}
              <span
                className={styles.node}
                aria-hidden="true"
                /* color as well as background: the current node's glow
                   is drawn from currentColor so it halos in its own
                   metal rather than in one fixed colour. */
                style={
                  past || now
                    ? {
                        background: METALS[rank.metal].stops[1],
                        color: METALS[rank.metal].stops[1],
                      }
                    : undefined
                }
              />
              <span className={styles.badge}>
                <RankInsignia rank={rank} size={now ? 28 : 19} />
              </span>
              <span
                className={styles.name}
                style={{ '--csf-metal': rank.gradient }}>
                {rank.name}
              </span>
              <span className={styles.points}>{rank.at}</span>
            </li>
          );
        })}
      </ol>
    </aside>
  );
}
