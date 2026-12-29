/**
 * Out of the way while you read, back the moment you reach for it.
 *
 * Scrolling down takes the chrome away, scrolling up brings it straight
 * back, which is what every reading app on a phone has settled on. The bar
 * at the bottom has behaved this way since it was built; the navbar now
 * does too, and the two have to agree to the pixel or the screen flickers
 * at both ends on the same flick.
 *
 * So the rule lives here rather than twice. Eight pixels of deadband, and
 * nothing hides inside the first 120 pixels of a page.
 */

import { useEffect, useState } from 'react';
import { useLocation } from '@docusaurus/router';

export default function useHideOnScroll() {
  const { pathname } = useLocation();
  const [hidden, setHidden] = useState(false);

  // Every page opens with the chrome showing. Arriving somewhere new with
  // the navigation already tucked away would mean the reader has to scroll
  // to discover that the site has any.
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

  return hidden;
}
