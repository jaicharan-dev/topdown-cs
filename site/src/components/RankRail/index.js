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
 * column is capped at 950px, so on a 1600px screen there are over 300
 * pixels of dead gutter down each side. A 200px rail parked in the right
 * one costs the page nothing.
 *
 * The spine is the part worth explaining. A two tone line, lit to here and
 * dark after, says only how far along you are, which the bar already said.
 * So it is drawn in the metals instead: you can read your whole history off
 * the line without reading a word, and the colour is not decoration, it is
 * the same eight metals the badges are cast in.
 *
 * It is cut into fourteen capsules rather than run as one gradient. As a
 * gradient the eight metals bled into each other and the lit part read as a
 * smudge with the nodes sitting on it like beads. One capsule per step,
 * each in the metal of the rank it leaves, puts a gap at every node so the
 * markers sit clean on the line, and the ladder reads as steps taken rather
 * than a bar somebody filled in. The flowchart rails segment the same way
 * when a topic is short enough, so the vocabulary is already on the site.
 *
 * Each capsule is drawn by the row above it rather than placed by index.
 * Index maths would need every row to be the same height forever; a row
 * drawing its own link to the next one is true whatever the rows do.
 */
import React from 'react';
import { METALS, RANKS, rankFor } from '@site/src/lib/ranks';
import RankInsignia from '@site/src/components/RankInsignia';
import styles from './styles.module.css';

export default function RankRail({ points }) {
  const current = rankFor(points);
  const index = current.index;

  return (
    <aside
      className={`csf-rank-rail ${styles.rail}`}
      aria-label="Rank ladder">
      {/* The visible card is a child, not the aside itself. Out in the
          gutter the aside is a bare full height shell so the card inside
          it can be sticky and travel the whole page; the aside carries no
          box of its own, which is also why it can be taken out of the
          grid flow without taking the card with it. */}
      <div className={styles.inner}>
        <div className={styles.head}>
          <span className={styles.headLabel}>Rank</span>
          <span className={styles.headLabel}>pt</span>
        </div>

        <ol className={styles.list}>
          {RANKS.map((rank, i) => {
            const past = i < index;
            const now = i === index;
            return (
              <li
                key={rank.name}
                className={styles.item}
                data-state={now ? 'current' : past ? 'past' : 'future'}
                aria-current={now ? 'step' : undefined}>
                {/* The link down to the next rank. Lit once that next rank
                    is reached, in the metal of this one, so the colour
                    changes where the rank does. The last row has nothing
                    below it to join. */}
                {i < RANKS.length - 1 && (
                  <span
                    className={styles.link}
                    aria-hidden="true"
                    style={
                      i < index
                        ? { background: METALS[rank.metal].stops[1] }
                        : undefined
                    }
                  />
                )}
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
      </div>
    </aside>
  );
}
