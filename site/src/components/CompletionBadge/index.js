/**
 * How many times this question has been finished.
 *
 * Rendered twice on a page, beside the title and again by the button at
 * the foot, from this one component so the two cannot drift apart.
 *
 * The number is the point. This used to read "Completed 3 times" in a
 * grey caption under the button, which is a sentence you have to read
 * rather than a figure you can see, and beside the title it said only
 * "Completed" until the third pass. Somebody working a problem set twice
 * wants to know which pass they are on at a glance, so the count is now a
 * numeral in its own chip, at full contrast, in both places.
 *
 * Renders nothing until the store has loaded and nothing for a page that
 * was never finished, so an unread page is not carrying an empty slot.
 */

import React from 'react';
import useProgress from '@site/src/hooks/useProgress';
import { timesLabel } from '@site/src/lib/progressStore';
import styles from './styles.module.css';

function Tick() {
  return (
    <svg
      className={styles.tick}
      viewBox="0 0 20 20"
      aria-hidden="true"
      focusable="false">
      <path
        d="M4 10.5l4 4 8-9"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function CompletionBadge({ contentId, compact = false }) {
  const { ready, isComplete, completionCount } = useProgress();

  if (!contentId || !ready || !isComplete(contentId)) return null;

  const times = Math.max(1, completionCount(contentId));

  return (
    <span className={styles.badge}>
      <Tick />
      {/* The foot of the page sits next to a button already reading
          "Completed", and the word twice in one row is noise. The number
          is the part that is not already on screen, so that is what the
          compact form keeps. */}
      {compact ? null : <span className={styles.label}>Completed</span>}
      <span className={styles.count} aria-hidden="true">
        {times}&times;
      </span>
      {/* The chip says "3x", which is clear to look at and useless to
          hear, so the spoken version is the whole sentence. */}
      <span className={styles.srOnly}>{timesLabel(times)}</span>
    </span>
  );
}
