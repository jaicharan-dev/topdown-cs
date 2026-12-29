/**
 * The reader's standing, on the homepage.
 *
 * Sits in the column that used to be reserved and empty. That column existed
 * only to balance the rail so the flowchart could sit on the page's centre
 * line; filling it with the numbers that make somebody come back costs
 * nothing and keeps the graph exactly where it was.
 *
 * Level and rank are deliberately not here. They live in the navbar, where
 * they follow the reader around the whole site, and showing the same two
 * numbers twice on one screen made neither of them worth reading.
 */

import React, { useEffect, useState } from 'react';
import Link from '@docusaurus/Link';
import DifficultyRing from '@site/src/components/DifficultyRing';
import GoogleMark from '@site/src/components/GoogleMark';
import SignInPrompt from '@site/src/components/SignInPrompt';
import manifest from '@site/src/data/contentManifest.json';
import useCloudSync from '@site/src/hooks/useCloudSync';
import useProgress from '@site/src/hooks/useProgress';
import useSession from '@site/src/hooks/useSession';
import { setGuest } from '@site/src/lib/guest';
import {
  activityStats,
  difficultyBreakdown,
  secondsOn,
  summarise,
  today,
} from '@site/src/lib/progressStore';
import { formatDuration } from '@site/src/lib/timeTracker';
import styles from './styles.module.css';


/**
 * The invitation, as one line, for the same reason as the strip above.
 *
 * Not the compact SignInPrompt: that is a heading, a sentence and a button,
 * and the whole point here is to be shorter than a sentence. The sentence is
 * on the progress page for anybody who wants it.
 */
function SignInStrip() {
  const { signIn } = useCloudSync();

  return (
    <div className={styles.strip} data-signin="true">
      <span className={styles.stripRow}>
        <span className={styles.stripPitch}>Track your progress</span>
        <button
          type="button"
          className={styles.stripSignIn}
          onClick={() => {
            // Asking for an account is the opposite of having decided not
            // to have one, so it clears the guest preference.
            setGuest(false);
            signIn();
          }}>
          <GoogleMark className={styles.stripMark} />
          <span>Sign in</span>
        </button>
      </span>
    </div>
  );
}

export default function HomeStats() {
  const { ready, store } = useProgress();
  const { canSave, resolving } = useSession();

  // Today's date is read after mount, never during render. On a
  // prerendered page the server would stamp the build's date here and the
  // browser would stamp a different one, and React would find two trees.
  // Until it arrives today's figure is simply absent, which is also what
  // it looks like on a day with no reading yet.
  const [day, setDay] = useState(null);
  useEffect(() => setDay(today()), []);

  // Everything here comes from localStorage, so the prerendered version has
  // nothing to say. The box keeps its shape while that resolves rather than
  // appearing and shoving the page around.
  const summary = summarise(store, manifest);
  const stats = activityStats(store);
  const breakdown = difficultyBreakdown(store, manifest);
  const todaySeconds = secondsOn(store, day);

  // Nothing is recorded without an account, so there is nothing true to put
  // here. The invitation goes in the same box, at the same width.
  if (!canSave) {
    return (
      <aside
        className={`csf-home-stats ${styles.shell}`}
        data-ready={resolving ? 'false' : 'true'}>
        <div className={styles.box}>
          <SignInPrompt compact>
            Pages you finish, your reading time, your level and your rank are
            kept with your account.
          </SignInPrompt>
        </div>

        {/* On a phone the invitation is a line too. Three sentences about
            what an account keeps, above a flowchart nobody can see yet, is
            the page arguing with itself. */}
        <SignInStrip />
      </aside>
    );
  }

  return (
    /* The global class is a layout hook: the homepage grid has to place this
       explicitly once the reserved column goes, and a CSS module name is not
       something custom.css can name.

       data-shape says which of the two this is, because the phone keeps one
       and drops the other. There used to be a strip here for a phone, the
       whole thing cut down to "0/421 done" and a bar, and the judgement
       that replaced it is the reader's: the flowchart below already says how
       far through they are, block by block, and a total above it was the same
       news twice. Signed out the strip stays, because an invitation is not a
       figure and nothing else on that screen gives one. */
    <aside
      className={`csf-home-stats ${styles.shell}`}
      data-shape="box"
      data-ready={ready ? 'true' : 'false'}>
      <div className={styles.box}>
        <DifficultyRing
          breakdown={breakdown}
          done={summary.completedPages}
          total={summary.totalPages}
        />

        <div className={styles.divider} />

        <dl className={styles.figures}>
          <div className={styles.figure}>
            <dt className={styles.label}>Read time</dt>
            <dd className={styles.value}>
              {formatDuration(stats.totalSeconds)}
            </dd>
          </div>
          {/* Only on a day that has some. A row reading +0m says nothing
              anybody wants to hear first thing in the morning, and the
              panel is better off two rows long until there is something
              to report. It climbs while they read: the tracker writes
              every fifteen seconds and this is reading the same store. */}
          {todaySeconds > 0 && (
            <div className={styles.figure}>
              <dt className={styles.label}>Today</dt>
              <dd className={`${styles.value} ${styles.today}`}>
                +{formatDuration(todaySeconds)}
              </dd>
            </div>
          )}
          <div className={styles.figure}>
            <dt className={styles.label}>Active days</dt>
            <dd className={styles.value}>{stats.activeDays}</dd>
          </div>
        </dl>

        {/* History rather than the dashboard: Progress is already a button in
            the navbar, so a second way to the same page is a wasted line. */}
        <Link className={styles.historyButton} to="/progress?at=history">
          History
        </Link>
      </div>
    </aside>
  );
}
