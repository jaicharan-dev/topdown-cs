/**
 * The headings of a page, as one mark on the breadcrumb row.
 *
 * The theme ships this as a full width bar reading "On this page" with a
 * chevron, sitting on a row of its own under the breadcrumb. On a 375 pixel
 * screen that row, the status strip above it and the breadcrumb between
 * them pushed the first word of a lesson 210 pixels down, a quarter of the
 * screen spent on furniture before the thing somebody came to read.
 *
 * So it is a mark now, and it moves up onto the breadcrumb row, which had
 * empty space at its right-hand end on every page. The row already carries
 * the way out of the page; this is the way around it, and the two belong
 * together. The stylesheet does the moving: this component is a button and
 * a panel, and custom.css lifts the pair into the row above.
 *
 * Replacing TOCCollapsible rather than restyling it. That component is a
 * button whose label is the words "On this page" and a list that opens
 * underneath it in the flow of the page, and neither of those survives the
 * change: the words go, and a list that pushed the lesson down the screen
 * every time it opened would hand back the room this is here to save.
 *
 * Above the drawer breakpoint none of this renders. The desktop page has
 * the floating table of contents down its right-hand side.
 */

import React, { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { useLocation } from '@docusaurus/router';
import { translate } from '@docusaurus/Translate';
import { ThemeClassNames } from '@docusaurus/theme-common';
import { useDoc } from '@docusaurus/plugin-content-docs/client';
import TOCItems from '@theme/TOCItems';
import styles from './styles.module.css';

/* Three of them, which is what this mark is everywhere else: there is more
   here than the row has room for. Rows behind the dots would have made it
   the Topics mark from the bar along the bottom, which is a different
   promise. */
function DotsMark() {
  return (
    <svg className={styles.dots} viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="3.2" cy="8" r="1.45" />
      <circle cx="8" cy="8" r="1.45" />
      <circle cx="12.8" cy="8" r="1.45" />
    </svg>
  );
}

export default function DocItemTOCMobile() {
  const { toc, frontMatter } = useDoc();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const boxRef = useRef(null);

  // A new page arrives with it shut. Nothing navigates away from a page
  // with this open except a heading on the page itself, and that one is
  // closed by the panel's own click.
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return undefined;

    const onDown = (event) => {
      if (boxRef.current && !boxRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    const onKey = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };

    // pointerdown rather than click: a tap that lands on the page behind
    // should shut this without also pressing whatever it landed on.
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  // A page with no headings is a page with nothing to list, and 185 of the
  // shorter ones are exactly that.
  if (!toc || toc.length === 0) {
    return null;
  }

  return (
    <div
      ref={boxRef}
      className={clsx(ThemeClassNames.docs.docTocMobile, styles.box)}>
      <button
        type="button"
        className={styles.trigger}
        aria-expanded={open}
        aria-label={translate({
          id: 'csf.toc.mobile',
          message: 'The headings on this page',
          description: 'Opens the list of headings on a phone',
        })}
        onClick={() => setOpen((shown) => !shown)}>
        <DotsMark />
      </button>

      {open && (
        <div className={styles.panel} onClick={() => setOpen(false)}>
          <TOCItems
            toc={toc}
            minHeadingLevel={frontMatter.toc_min_heading_level}
            maxHeadingLevel={frontMatter.toc_max_heading_level}
            className={styles.list}
            linkClassName={styles.link}
          />
        </div>
      )}
    </div>
  );
}
