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
 * The navbar itself now goes away on the way down the page, the same way
 * the bottom bar does and off the same hook, so a flick that clears the
 * bottom of the screen clears the top of it too. The flag goes on the
 * document rather than on the bar because the bar is the theme's own
 * element and this component only wraps it. It is never set above the
 * drawer breakpoint, and the stylesheet ignores it while the drawer is
 * open, so a menu cannot slide off the top of the screen with somebody's
 * finger in it.
 */

import React, { useEffect } from 'react';
import Navbar from '@theme-original/Navbar';
import BottomBar from '@site/src/components/BottomBar';
import TopStatus from '@site/src/components/TopStatus';
import useHideOnScroll from '@site/src/hooks/useHideOnScroll';

export default function NavbarWrapper(props) {
  const hidden = useHideOnScroll();

  useEffect(() => {
    const root = document.documentElement;
    if (hidden) {
      root.setAttribute('data-csf-chrome', 'hidden');
    } else {
      root.removeAttribute('data-csf-chrome');
    }
    return () => root.removeAttribute('data-csf-chrome');
  }, [hidden]);

  return (
    <>
      <Navbar {...props} />
      <TopStatus />
      <BottomBar />
    </>
  );
}
