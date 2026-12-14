/**
 * The per-page completion control.
 *
 * Sits at the FOOT of the page rather than the header, deliberately: you mark
 * something complete after reading it, and a button beside the title invites
 * ticking a page you have not read. The tick is self-reported, which is the
 * honest version for now; inferring completion from scroll depth and dwell
 * time is a later refinement rather than a replacement.
 *
 * Progress belongs to an account, so a tick without one does not quietly
 * save to this browser: it asks for the account instead. Pretending to
 * record something that will vanish with the site data, and that no other
 * device will ever see, is the worse of the two.
 */

import Link from '@docusaurus/Link';
import React, { useEffect, useRef, useState } from 'react';
import CompletionBadge from '@site/src/components/CompletionBadge';
import { usePageCheckpoints } from '@site/src/components/Checkpoint';
import useProgress from '@site/src/hooks/useProgress';
import useSession from '@site/src/hooks/useSession';
import useCloudSync from '@site/src/hooks/useCloudSync';
import { setGuest } from '@site/src/lib/guest';
import styles from './styles.module.css';

function CheckIcon() {
  return (
    <svg
      className={styles.icon}
      viewBox="0 0 20 20"
      aria-hidden="true"
      focusable="false">
      <path
        d="M4 10.5l4 4 8-9"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * What stands in for the button on a page that has checkpoints.
 *
 * It says where you are rather than asking anything, because the asking
 * already happened five times on the way down.
 */
function RepeatIcon() {
  return (
    <svg
      className={styles.againIcon}
      viewBox="0 0 20 20"
      aria-hidden="true"
      focusable="false">
      <path
        d="M16.5 8a6.5 6.5 0 1 0-.6 4"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M16.8 3.4V8h-4.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CheckpointTally({ ready, ticked, total }) {
  const finished = ready && ticked >= total;

  return (
    <div className={styles.wrapper}>
      <p className={styles.note} data-complete={finished ? 'true' : 'false'}>
        {!ready ? (
          null
        ) : finished ? (
          <>
            All {total} checkpoints done, so this page is complete.{' '}
            <Link to="/progress">See your progress</Link>.
          </>
        ) : (
          <>
            {ticked} of {total} checkpoints ticked. The last one marks the
            page complete.
          </>
        )}
      </p>
    </div>
  );
}

export default function MarkComplete({ contentId }) {
  const {
    ready,
    isComplete,
    isCheckpointDone,
    toggle,
    markAgain,
  } = useProgress();
  const { canSave, resolving, guest } = useSession();
  const { signIn } = useCloudSync();
  const { list } = usePageCheckpoints();
  const [asking, setAsking] = useState(false);

  // One repeat per visit. The button called markAgain on every press, so
  // holding it down was a way to claim a page had been read ninety times
  // in ten seconds, which makes the count worth nothing. Reading a page
  // again means opening it again, so the allowance resets on mount and
  // when the page changes under a client-side navigation.
  const [againUsed, setAgainUsed] = useState(false);
  useEffect(() => {
    setAgainUsed(false);
  }, [contentId]);

  const done = Boolean(contentId) && ready && isComplete(contentId);

  /*
   * Whether the tick has just been earned, as opposed to merely being
   * true.
   *
   * The tick and the ring are animated on the press, and only on the
   * press. Keying them off `done` alone would replay the whole thing
   * every time somebody opened a page they had already finished, which
   * turns a small reward into a twitch, and would fire it during the
   * first paint of every completed page on the site.
   *
   * Nothing counts until `ready`, and the first ready render only
   * records where things stand. Without that, a page finished last
   * March would animate on arrival: `done` is false while the store is
   * still loading and true a moment later, which is a flip that looks
   * exactly like a press and is not one.
   *
   * Computed before the early return below, because a hook cannot live
   * after one.
   */
  const wasDone = useRef(null);
  const [justDone, setJustDone] = useState(false);
  useEffect(() => {
    if (!ready) return undefined;
    const before = wasDone.current;
    wasDone.current = done;
    // Strictly false to true, so the null of the first look does not
    // count as "was not done".
    if (before !== false || !done) return undefined;
    setJustDone(true);
    // Cleared again so the attribute is not left on the element: a style
    // that is always present is a style that cannot announce anything.
    const timer = setTimeout(() => setJustDone(false), 420);
    return () => clearTimeout(timer);
  }, [done, ready]);

  if (!contentId) return null;

  // A page with checkpoints is finished by its last tick, so a button here
  // could only disagree with the ticks above it. It reports instead.
  if (list.length > 0) {
    const ticked = list.filter((entry) =>
      isCheckpointDone(contentId, entry.id)
    ).length;
    return (
      <CheckpointTally ready={ready} ticked={ticked} total={list.length} />
    );
  }

  const onToggle = () => {
    // toggle refuses without an account and says so by returning false,
    // which is the cue to offer one rather than to do nothing.
    if (!toggle(contentId)) setAsking(true);
  };

  const onAgain = () => {
    if (againUsed) return;
    // A refusal is the signed-out case, not a used-up allowance, so the
    // visit is only spent once something was actually recorded.
    if (!markAgain(contentId)) {
      setAsking(true);
      return;
    }
    setAgainUsed(true);
  };

  return (
    <div className={styles.wrapper}>
      <div className={styles.row}>
        <button
          type="button"
          className={styles.button}
          data-complete={done ? 'true' : 'false'}
          data-just-done={justDone ? 'true' : undefined}
          disabled={!ready || resolving}
          aria-pressed={done}
          title={done ? 'Click to undo this' : undefined}
          onClick={onToggle}>
          <span className={styles.box} aria-hidden="true">
            {done && <CheckIcon />}
          </span>
          <span>{done ? 'Completed' : 'Mark as complete'}</span>
        </button>

        {/* Only once there is something to repeat. The button above is a
            toggle, so on its own it can say "done" and "not done" but never
            "done again", and without this a second pass months later could
            only be recorded by unticking and reticking, which nets to
            nothing and loses the fact that it happened. */}
        {done ? (
          <button
            type="button"
            className={styles.again}
            disabled={!ready || resolving || againUsed}
            title={
              againUsed
                ? 'Already counted on this visit. Open the page again to record another pass.'
                : 'Record another pass through this page'
            }
            onClick={onAgain}>
            <RepeatIcon />
            <span>{againUsed ? 'Counted' : 'Mark again'}</span>
          </button>
        ) : null}

        {/* The same chip that sits beside the title, so the figure reads
            the same in both places. */}
        <CompletionBadge contentId={contentId} compact />
      </div>

      {asking ? (
        <div className={styles.prompt} role="status">
          <p className={styles.promptText}>
            <strong>Sign in to save your progress.</strong> Ticking a page
            keeps it against your account, along with your reading history and
            your level, on every device you use.
          </p>
          <div className={styles.promptActions}>
            <button
              type="button"
              className={styles.signIn}
              onClick={() => signIn()}>
              Sign in
            </button>
            <button
              type="button"
              className={styles.later}
              onClick={() => {
                // Choosing to browse without an account is an answer, and it
                // stops the site asking again on the next page.
                setGuest(true);
                setAsking(false);
              }}>
              Keep browsing
            </button>
          </div>
        </div>
      ) : (
        <p className={styles.note}>
          {done ? (
            <>
              {againUsed
                ? 'Counted for this visit. Open the page again to record another pass. '
                : 'Saved to your account. '}
              <Link to="/progress">See your progress</Link>.
            </>
          ) : canSave ? null : guest ? (
            'Reading as a guest. Sign in to start tracking your progress.'
          ) : (
            'Sign in to track your progress.'
          )}
        </p>
      )}
    </div>
  );
}
