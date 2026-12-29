/**
 * The navbar, with the phone's navigation bar after it.
 *
 * Wrapping rather than replacing: the original keeps the drawer, the search
 * slot, the theme toggle and the scroll behaviour, and this adds the bottom
 * bar after it. Rendered here rather than in a page because it has to
 * survive moving between pages, and here rather than in Root because the
 * navbar is already the one thing on every page that is about getting
 * somewhere else.
 *
 * Two additions, one at each end of a phone screen, and the split between
 * them is the point: TopStatus is what you look at and BottomBar is what
 * you press. Nothing is in both. What used to be here was MobileBar, which
 * was half of each, and so ended up duplicating the bottom bar's Progress
 * tab while being the only place the reader's rank appeared.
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
