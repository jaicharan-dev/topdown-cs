/**
 * The tick beside a question's title.
 *
 * Says two things the foot of the page cannot, because by the time somebody
 * has scrolled to the foot they have already read the answer: that they have
 * been here before and finished it, and how many times. On a problem set
 * people work through twice, that second number is the only thing on the
 * page that distinguishes a first attempt from a revision.
 *
 * Renders nothing until the store has loaded and nothing for a page that was
 * never finished, so an unread page is not carrying an empty slot.
 */

import React from 'react';
import useProgress from '@site/src/hooks/useProgress';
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
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function CompletionBadge({ contentId }) {
  const { ready, isComplete, completionCount } = useProgress();

  if (!contentId || !ready || !isComplete(contentId)) return null;

  const times = completionCount(contentId);

  return (
    <span
      className={styles.badge}
      title={
        times > 1
          ? `You have completed this ${times} times`
          : 'You have completed this'
      }>
      <Tick />
      <span className={styles.label}>
        Completed{times > 1 ? ` ${times}\u00a0times` : ''}
      </span>
    </span>
  );
}
