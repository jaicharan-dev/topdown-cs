/**
 * Counts a figure up from zero, once.
 *
 * Only the first time it has a number to show. A total that re-rolled from
 * zero every time it changed would mean finishing a page sent the figure
 * beside it back to nothing and made the reader watch it climb again, which
 * reads as a reset rather than as an increment.
 *
 * One requestAnimationFrame loop, for about half a second, and then it is
 * done. There is no interval left running and nothing still working on a tab
 * that has been left open: the loop ends by itself when it arrives.
 *
 * While it is running the hook owns the number. The rest of the time it hands
 * back whatever it was given, untouched, so a figure that changes afterwards
 * is correct on the very frame it changes rather than a render later.
 *
 * It does nothing at all when:
 *   - there is no browser yet, so the prerendered HTML holds the real number
 *     rather than a zero that a crawler would read as the truth,
 *   - the reader has asked their system for less motion,
 *   - the figure is zero, where there is nothing to count.
 */

import { useEffect, useRef, useState } from 'react';
import useIsBrowser from '@docusaurus/useIsBrowser';

const DURATION = 520;

/** Fast out, slow in: the same shape as the CSS curve, in one line. */
function ease(t) {
  return 1 - Math.pow(1 - t, 3);
}

export default function useCountUp(value, options = {}) {
  const { enabled = true, duration = DURATION } = options;
  const isBrowser = useIsBrowser();
  const target = Number.isFinite(value) ? value : 0;

  /** A number while the count is running, null the rest of the time. */
  const [shown, setShown] = useState(null);
  const hasRun = useRef(false);

  useEffect(() => {
    if (!isBrowser || !enabled || hasRun.current || !target) return undefined;

    // Read directly rather than relying on the stylesheet's blanket rule:
    // this one is JavaScript, and CSS cannot switch it off.
    const reduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    hasRun.current = true;
    if (reduced) return undefined;

    let frame = 0;
    const start = performance.now();

    const step = (now) => {
      const t = Math.min(1, (now - start) / duration);
      if (t >= 1) {
        // Hand the number back rather than setting it to the target, so
        // that the figure is live again the moment the count finishes.
        setShown(null);
        return;
      }
      setShown(Math.round(target * ease(t)));
      frame = requestAnimationFrame(step);
    };

    setShown(0);
    frame = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(frame);
      setShown(null);
    };
  }, [isBrowser, enabled, target, duration]);

  return shown === null ? target : shown;
}
