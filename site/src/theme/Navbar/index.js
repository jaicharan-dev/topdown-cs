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
 * What used to be here was MobileBar, a second row of level, rank and
 * activity under the bar. The bottom bar replaced it: see
 * src/components/BottomBar/index.js for why keeping both would have been
 * paying twice for the same three numbers.
 */

import React from 'react';
import Navbar from '@theme-original/Navbar';
import BottomBar from '@site/src/components/BottomBar';

export default function NavbarWrapper(props) {
  return (
    <>
      <Navbar {...props} />
      <BottomBar />
    </>
  );
}
