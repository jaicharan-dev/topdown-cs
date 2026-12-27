/**
 * The congratulation shown when a reader earns a new rank.
 *
 * Ranks only, never levels. A level is a number that goes up on its own and
 * a rank is a thing you become, and stopping somebody mid page to tell them
 * a number changed is how a reward turns into an interruption.
 *
 * ---- What stops it firing twice ----
 *
 * The store carries the highest rank index already announced. The rank a
 * reader holds is derived from their points, so it cannot be used on its
 * own: it is just as true on the next page load, and on the one after that.
 * Comparing against a recorded mark is what turns a standing fact into an
 * event.
 *
 * The mark is written at the moment the announcement opens rather than when
 * it is dismissed. A reader who closes the tab instead of pressing the
 * button has still been told.
 *
 * A store that has never recorded a mark is seeded in silence. That covers
 * both a reader who had been reading long before this existed, who would
 * otherwise be congratulated for a rank they have held for weeks, and a
 * brand new one, who is Beginner and has earned nothing yet.
 *
 * Two ranks at once is possible, by ticking the last checkpoints of a long
 * page or by a merge landing a phone's reading on a laptop. Only the rank
 * they now hold is announced. Two congratulations back to back makes the
 * second one furniture, and nobody is sorry to have skipped the lesser of
 * the two. The mark they came from is still the badge that leaves, so the
 * jump is shown as the jump it was rather than as the last step of it.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import useProgress from '@site/src/hooks/useProgress';
import manifest from '@site/src/data/contentManifest.json';
import RankInsignia from '@site/src/components/RankInsignia';
import { METALS, RANKS, rankFor } from '@site/src/lib/ranks';
import styles from './styles.module.css';

/* Long enough that the announcement follows the tick rather than fighting
   it: the press has its own feedback, and landing on top of that reads as a
   mis-click rather than a reward. */
const SETTLE_MS = 700;

export default function RankUp() {
  const { ready, store, canSave, markRankSeen, summarise } = useProgress();
  const [shown, setShown] = useState(null);
  const button = useRef(null);
  const returnTo = useRef(null);

  const points = ready && canSave ? summarise(store, manifest).completedPoints : 0;
  const rank = rankFor(points);
  const seen = store.rankSeen;

  useEffect(() => {
    // Nothing happens without an account, and that includes the seeding.
    //
    // The store a signed out reader is handed is empty, so their points
    // read zero and their rank reads Beginner. Seeding from that would
    // write a mark of 0 over a store that has no mark yet, and the reader
    // whose session had simply not resolved yet would then be congratulated
    // for the rank they already held the moment it did.
    if (!ready || !canSave) return undefined;

    // Never recorded: seed it to where they stand and say nothing.
    if (!Number.isInteger(seen)) {
      markRankSeen(rank.index);
      return undefined;
    }

    if (rank.index <= seen) return undefined;

    const timer = setTimeout(() => {
      // Both ends are recorded. The mark is where they were, which is the
      // badge that has actually been on their screen, and it is not always
      // the rank directly below the new one: two ranks can land together.
      setShown({ from: seen, to: rank.index });
      markRankSeen(rank.index);
    }, SETTLE_MS);
    return () => clearTimeout(timer);
  }, [ready, canSave, rank.index, seen, markRankSeen]);

  const close = useCallback(() => {
    setShown(null);
    // Back where they were, so a keyboard reader is not dropped at the top
    // of the document by a dialog they did not open.
    if (returnTo.current && returnTo.current.focus) returnTo.current.focus();
    returnTo.current = null;
  }, []);

  useEffect(() => {
    if (!shown) return undefined;
    returnTo.current = document.activeElement;
    if (button.current) button.current.focus();

    const onKey = (event) => {
      if (event.key === 'Escape') close();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [shown, close]);

  if (!shown) return null;

  const earned = RANKS[shown.to];
  const previous = RANKS[shown.from] || null;
  const metal = METALS[earned.metal];

  return (
    <div
      className={styles.scrim}
      role="dialog"
      aria-modal="true"
      aria-labelledby="csf-rankup-name"
      onClick={close}
    >
      <div
        className={styles.card}
        /* The card swallows its own clicks so a press inside it does not
           reach the scrim and dismiss the thing being read. */
        onClick={(event) => event.stopPropagation()}
      >
        <p className={styles.eyebrow}>Rank up</p>

        <div className={styles.stage}>
          {previous && (
            <span className={styles.old} aria-hidden="true">
              <RankInsignia rank={previous} size={74} />
            </span>
          )}
          <span className={styles.new}>
            <RankInsignia rank={earned} size={74} />
          </span>
          <span className={styles.sweep} aria-hidden="true" />
        </div>

        <p
          className={styles.name}
          id="csf-rankup-name"
          style={{ '--csf-metal': metal ? metal.gradient : 'none' }}
        >
          {earned.name}
        </p>
        <p className={styles.points}>{earned.at} pts</p>

        <button type="button" className={styles.button} onClick={close} ref={button}>
          Keep reading
        </button>
      </div>
    </div>
  );
}
