/**
 * Where you left off, on the home screen of a phone.
 *
 * The rule for which page comes next is not here. It is in lib/resume.js,
 * with its reasoning, and it has been running on the laptop for a while
 * behind the Progress button in the navbar. That button does not exist on
 * a phone any more, so the one thing on the site that answers "what now"
 * had no door on the device most readers are holding. This is the door.
 *
 * Only the next page, where the laptop's panel shows the last one too.
 * There is room for one of them on a phone and "what now" is the question
 * that brings somebody back; "what did I just do" is not.
 *
 * Drawn only below the drawer breakpoint, by a rule in custom.css rather
 * than a width read here. On a laptop the navbar panel already carries
 * this, and a second copy on the page would be the duplication the mobile
 * work has spent its time removing.
 */

import React from 'react';
import Link from '@docusaurus/Link';
import useProgress from '@site/src/hooks/useProgress';
import useSession from '@site/src/hooks/useSession';
import { resumeFor } from '@site/src/lib/resume';
import { minutesFor } from '@site/src/lib/topics';
import styles from './styles.module.css';

export default function ContinueReading() {
  const { ready, store } = useProgress();
  const { canSave } = useSession();

  // Nothing before the store has loaded: the page is prerendered, so a card
  // drawn from an empty store would say "Start here" to a reader who is on
  // question ninety and then change its mind.
  if (!ready || !canSave) return null;

  const { next, nextBlock, carryOn, last, allDone } = resumeFor(store);

  // Every page finished. The laptop's panel says so in a sentence, which is
  // worth the room in a panel somebody opened on purpose and is not worth a
  // permanent card at the top of the home screen.
  if (allDone || !next) return null;

  return (
    <Link className={`csf-continue ${styles.card}`} to={next.url}>
      <span className={styles.body}>
        <span className={styles.kicker}>
          {carryOn ? 'Carry on' : last ? 'Start next' : 'Start here'}
        </span>
        <span className={styles.title}>{next.title}</span>
        {/* The separators hold a comma each, so a screen reader gets
            "Arrays and Hashing, 5 min, medium" rather than the three facts
            run together. Same trick as the navbar panel. */}
        <span className={styles.meta}>
          {nextBlock.label}
          <span className={styles.dot}>,</span>
          {minutesFor(next.words)} min
          <span className={styles.dot}>,</span>
          <span data-band={next.difficulty}>{next.difficulty}</span>
        </span>
      </span>

      {/* An arrow rather than a play triangle: this opens a page, it does
          not start anything running. */}
      <span className={styles.go} aria-hidden="true">
        <svg viewBox="0 0 16 16">
          <path
            d="M3 8h9M8.5 4.5L12 8l-3.5 3.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    </Link>
  );
}
