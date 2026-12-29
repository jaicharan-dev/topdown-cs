/**
 * The four destinations, at the bottom of a phone screen.
 *
 * Everything that navigated this site used to live in the top bar, which on
 * a phone is the furthest part of the screen from the thumb holding it. The
 * bottom 104 pixels, the easiest place on the whole screen to reach, held
 * nothing at all. This is that space put to work.
 *
 * It replaces the level and rank row that used to sit under the navbar.
 * That row was a status readout rather than a way to go anywhere, and the
 * Progress tab here carries the same numbers one tap away in a place that
 * never moves, so keeping both would have been paying twice.
 *
 * It hides while you are reading. Scrolling down takes it away, scrolling
 * up brings it straight back, which is the behaviour every reading app on a
 * phone has settled on. A lesson is the one page where the screen is most
 * precious, and a reader who wants to go somewhere flicks up by reflex.
 *
 * Below the drawer breakpoint only. Above it the navbar has room for all of
 * this and a bar across the bottom of a laptop screen would be furniture
 * with nothing to do.
 */

import React, { useEffect, useState } from 'react';
import Link from '@docusaurus/Link';
import { useLocation } from '@docusaurus/router';
import useIsBrowser from '@docusaurus/useIsBrowser';
import useCloudSync from '@site/src/hooks/useCloudSync';
import useCurrentPage from '@site/src/hooks/useCurrentPage';
import useSession from '@site/src/hooks/useSession';
import { setGuest } from '@site/src/lib/guest';
import { homeHrefFor, homeLabelFor } from '@site/src/lib/homeTab';
import styles from './styles.module.css';

/* The house from the navbar's own Home button, so the two agree. */
function HomeMark() {
  return (
    <svg className={styles.icon} viewBox="0 0 16 16" aria-hidden="true">
      <path d="M8 1.5 1.5 7.2V14h4.6V9.6h3.8V14h4.6V7.2Z" />
    </svg>
  );
}

/* Rows with a marker against each, which is what a block list looks like
   from far enough away. */
function TopicsMark() {
  return (
    <svg className={styles.iconStroke} viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="2.6" cy="4" r="1.2" />
      <circle cx="2.6" cy="8" r="1.2" />
      <circle cx="2.6" cy="12" r="1.2" />
      <path d="M6.2 4h7.2M6.2 8h7.2M6.2 12h7.2" />
    </svg>
  );
}

/* The same four bars the old row used for Activity. */
function ProgressMark() {
  return (
    <svg className={styles.icon} viewBox="0 0 16 16" aria-hidden="true">
      <rect x="1.5" y="9" width="2.6" height="5.5" rx="1" />
      <rect x="5.4" y="5.5" width="2.6" height="9" rx="1" />
      <rect x="9.3" y="7.5" width="2.6" height="7" rx="1" />
      <rect x="13.2" y="3" width="2.6" height="11.5" rx="1" />
    </svg>
  );
}

/* The same figure the account control falls back to. Anything but a
   question mark. */
function PersonMark() {
  return (
    <svg className={styles.iconStroke} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="8.5" r="3.6" />
      <path d="M4.8 20c0-3.6 3.2-5.8 7.2-5.8s7.2 2.2 7.2 5.8" />
    </svg>
  );
}

export default function BottomBar() {
  const page = useCurrentPage();
  const { pathname, search } = useLocation();
  const isBrowser = useIsBrowser();
  const { signIn } = useCloudSync();
  const { enabled, signedIn, resolving } = useSession();
  const [hidden, setHidden] = useState(false);

  // Every page opens with the bar showing. Arriving somewhere new with the
  // navigation already tucked away would mean the reader has to scroll to
  // discover that the site has any.
  useEffect(() => {
    setHidden(false);
  }, [pathname]);

  useEffect(() => {
    let last = window.scrollY;
    let frame = 0;

    const read = () => {
      frame = 0;
      const y = window.scrollY;
      const moved = y - last;

      // Eight pixels of deadband. Without it the bar flickers on the small
      // corrections a finger makes while it is resting on the screen, and
      // on the rubber band at either end of the page.
      if (Math.abs(moved) < 8) return;
      last = y;

      // The first screen never hides it. Near the top of a page there is
      // nothing gained by the room and the reader has not committed to
      // reading yet.
      setHidden(moved > 0 && y > 120);
    };

    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(read);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  const onProgress = pathname.startsWith('/progress');

  // Which half of the progress page is behind the query string, and the
  // query string is the one part of a URL the build cannot know: every page
  // is rendered to static HTML at a path, with no search. So the server
  // says Progress and the browser says You, and React keeps the server's
  // answer when a hydrated attribute disagrees rather than correcting it,
  // which left You dead on a cold load of /progress?at=profile.
  //
  // The guard makes the first render on the client match the server, and
  // the second one, after mount, tells the truth.
  const atProfile = isBrowser && onProgress && search.includes('at=profile');
  const signedOut = enabled && !signedIn && !resolving;

  return (
    <nav
      className={`csf-bottom-bar ${styles.bar}`}
      data-hidden={hidden ? 'true' : 'false'}
      aria-label="Main">
      <Link
        className={styles.tab}
        to={homeHrefFor(page)}
        data-active={pathname === '/' ? 'true' : 'false'}
        aria-label={homeLabelFor(page)}>
        <HomeMark />
        <span className={styles.word}>Home</span>
      </Link>

      <Link
        className={styles.tab}
        to="/topics"
        data-active={pathname.startsWith('/topics') ? 'true' : 'false'}>
        <TopicsMark />
        <span className={styles.word}>Topics</span>
      </Link>

      <Link
        className={styles.tab}
        to="/progress?at=standing"
        data-active={onProgress && !atProfile ? 'true' : 'false'}>
        <ProgressMark />
        <span className={styles.word}>Progress</span>
      </Link>

      {/* Signed out, the fourth tab is the way in rather than a page about
          somebody the site has never met. Signing in also ends guest mode,
          for the same reason as in the navbar: asking for an account is the
          opposite of having decided not to have one. */}
      {signedOut ? (
        <button
          type="button"
          className={styles.tab}
          data-active="false"
          onClick={() => {
            setGuest(false);
            signIn();
          }}>
          <PersonMark />
          <span className={styles.word}>Sign in</span>
        </button>
      ) : (
        <Link
          className={styles.tab}
          to="/progress?at=profile"
          data-active={atProfile ? 'true' : 'false'}>
          <PersonMark />
          <span className={styles.word}>You</span>
        </Link>
      )}
    </nav>
  );
}
