/**
 * The navbar, with the phone's two bars after it.
 *
 * Wrapping rather than replacing: the original keeps the drawer, the search
 * slot, the theme toggle and the scroll behaviour, and this adds the rest.
 * Rendered here rather than in a page because it has to survive moving
 * between pages, and here rather than in Root because the navbar is already
 * the one thing on every page that is about getting somewhere else.
 *
 * Two additions, one at each end of a phone screen, and the split between
 * them is the point: TopStatus is what you look at and BottomBar is what
 * you press. Nothing is in both.
 *
 * On a phone the navbar itself is not drawn at all. It had come down to a
 * wordmark and a face; the mark is a cell in TopStatus now and the face is
 * a tab in BottomBar, so the bar was sixty pixels holding nothing of its
 * own. The stylesheet brings it back for as long as the drawer is open,
 * because the theme draws the drawer inside it. It is still the whole
 * navbar above that breakpoint, where there is room for it.
 *
 * TopStatus is in the normal flow, so it leaves on the way down the page by
 * scrolling away like anything else. Only the bottom bar, which is fixed,
 * needs telling.
 */

import React from 'react';
import Navbar from '@theme-original/Navbar';
import BottomBar from '@site/src/components/BottomBar';
import TopStatus from '@site/src/components/TopStatus';

export default function NavbarWrapper(props) {
  return (
    <>
      <Navbar {...props} />
      <TopStatus />
      <BottomBar />
    </>
  );
}
