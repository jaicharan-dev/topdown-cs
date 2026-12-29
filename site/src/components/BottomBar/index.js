/**
 * The five destinations, at the bottom of a phone screen.
 *
 * Everything that navigated this site used to live in the top bar, which on
 * a phone is the furthest part of the screen from the thumb holding it. The
 * bottom 104 pixels, the easiest place on the whole screen to reach, held
 * nothing at all. This is that space put to work.
 *
 * Five places, and only places: Profile, Progress, Search, Topics and
 * Home. Search is here because it was reachable on a phone only from
 * inside the menu button, which is to say the best thing on this site was
 * the hardest thing to find on it.
 *
 * The profile joined them when the bar at the top of the screen went. That
 * bar was sixty pixels holding a wordmark and a face; the mark moved into
 * the status row and the face came down here, which is the half of the
 * screen a thumb can reach anyway.
 *
 * It sits at the far left, which is the seat nobody's thumb finds first,
 * and that is deliberate. The reason Home is at the right is that a right
 * thumb rests there and Home is pressed on the way to everything else. The
 * same reasoning, run the other way, puts the page a reader opens about
 * twice as far from that thumb as the row allows. So the row reads from
 * least used to most used: face, figures, search, topics, home.
 *
 * Marks, no words. The words were kept at first on the argument that four
 * unlabelled marks cost the reader a guess; a house, a list, a lens and a
 * bar chart turned out not to need the guess, and dropping them bought the
 * marks three pixels each.
 *
 * Home sits at the right-hand end and Progress at the left, which is the
 * reverse of the order these were built in. A right thumb rests nearest the
 * right-hand end, and Home is the one of the four that gets pressed on the
 * way to everything else.
 *
 * It hides while you are reading, on the same hook as the navbar, so one
 * flick clears both ends of the screen together.
 *
 * Below the drawer breakpoint only. Above it the navbar has room for all of
 * this and a bar across the bottom of a laptop screen would be furniture
 * with nothing to do.
 */

import React from 'react';
import Link from '@docusaurus/Link';
import useIsBrowser from '@docusaurus/useIsBrowser';
import { useLocation } from '@docusaurus/router';
import useCurrentPage from '@site/src/hooks/useCurrentPage';
import useHideOnScroll from '@site/src/hooks/useHideOnScroll';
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

/* A head and shoulders, no surrounding ring. The ring is what every other
   mark in this row does without, and at seventeen pixels it turns the
   figure inside it into a smudge. */
function ProfileMark() {
  return (
    <svg className={styles.iconStroke} viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="5.3" r="2.9" />
      <path d="M2.7 14.3a5.4 5.4 0 0 1 10.6 0" />
    </svg>
  );
}

/* A lens, at twenty pixels. The handle stops short of the rim so the two
   shapes read as one object rather than a circle with a line through it. */
function SearchMark() {
  return (
    <svg className={styles.iconStroke} viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="7" cy="7" r="4.4" />
      <path d="M10.3 10.3 13.6 13.6" />
    </svg>
  );
}

export default function BottomBar() {
  const page = useCurrentPage();
  const { pathname, search } = useLocation();
  const hidden = useHideOnScroll();
  // The two tabs that share /progress are told apart by the query, and a
  // query does not exist until there is a browser. Reading it during the
  // server render, or during the first client one, is how an attribute
  // ends up frozen at whatever the build guessed.
  const isBrowser = useIsBrowser();

  const onProgressPage = pathname.startsWith('/progress');
  const onProfile =
    isBrowser &&
    onProgressPage &&
    new URLSearchParams(search).get('at') === 'profile';

  return (
    <nav
      className={`csf-bottom-bar ${styles.bar}`}
      data-hidden={hidden ? 'true' : 'false'}
      aria-label="Main">
      <Link
        className={styles.tab}
        to="/progress?at=profile"
        data-active={onProfile ? 'true' : 'false'}>
        <span className={styles.pill}>
          <ProfileMark />
        </span>
        <span className={styles.sr}>Profile</span>
      </Link>

      <Link
        className={styles.tab}
        to="/progress?at=standing"
        data-active={onProgressPage && !onProfile ? 'true' : 'false'}>
        {/* The mark sits in a box of its own so that the tab you are on can
            be filled behind it. Filling the whole cell instead puts an 87
            pixel block of colour in a 355 pixel bar, which reads as a
            pressed button rather than as where you are. */}
        <span className={styles.pill}>
          <ProgressMark />
        </span>
        <span className={styles.sr}>Progress</span>
      </Link>

      {/* The search plugin ships a page of its own, so this is a link like
          the others rather than something that reaches into the navbar to
          press the box hidden in there. */}
      <Link
        className={styles.tab}
        to="/search"
        data-active={pathname.startsWith('/search') ? 'true' : 'false'}>
        <span className={styles.pill}>
          <SearchMark />
        </span>
        <span className={styles.sr}>Search</span>
      </Link>

      <Link
        className={styles.tab}
        to="/topics"
        data-active={pathname.startsWith('/topics') ? 'true' : 'false'}>
        <span className={styles.pill}>
          <TopicsMark />
        </span>
        <span className={styles.sr}>Topics</span>
      </Link>

      <Link
        className={styles.tab}
        to={homeHrefFor(page)}
        data-active={pathname === '/' ? 'true' : 'false'}
        aria-label={homeLabelFor(page)}>
        <span className={styles.pill}>
          <HomeMark />
        </span>
        <span className={styles.sr}>Home</span>
      </Link>
    </nav>
  );
}
