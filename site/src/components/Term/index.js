/**
 * A technical term, marked in the text, explained on demand.
 *
 * Written in a page as <T>method signature</T>. The key into the glossary
 * is derived from the words themselves, so the common case needs nothing
 * but the tag; a surface form that does not match, such as a plural or a
 * phrase, passes one: <T id="method-signature">signatures</T>.
 *
 * ---- Why the card is positioned by hand ----
 *
 * The obvious version is a CSS-only popup placed against the marked word.
 * It breaks at both ends of a line: a term near the right edge of the
 * column pushes a 260px card off the page, and a term in the first line of
 * a section puts it behind the sticky navbar. So the card is fixed and
 * placed from the marker's own rectangle, clamped to the viewport, which is
 * the same approach the heatmap readout takes and for the same reason.
 *
 * It is also rendered through a portal into the body, which is not
 * decoration. This site puts a transform on `article` and on the markdown
 * wrapper, and any transform makes that element the containing block for
 * the fixed elements inside it, so a card left where it is written is
 * placed against the article rather than against the window. Measured on
 * the built page: a card for a term in the middle of the screen landed 292
 * pixels above the top of it and 64 past the right edge.
 *
 * ---- Why a button ----
 *
 * It has to be reachable without a mouse, and a <span> with a hover handler
 * is not. A button carries the keyboard behaviour and the announcement for
 * free; the styling takes the button chrome away again.
 */

import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from '@docusaurus/Link';
import useCurrentPage from '@site/src/hooks/useCurrentPage';
import glossary from '@site/src/data/glossary.json';
import manifest from '@site/src/data/contentManifest.json';
import styles from './styles.module.css';

const GAP = 10;
const EDGE = 12;
const CARD = 268;

/** Hyphenated, lower case, no punctuation: "Method signature" -> "method-signature". */
export function keyFor(text) {
  return String(text)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const pageById = new Map(manifest.pages.map((page) => [page.id, page]));

/**
 * A Map, not the parsed object.
 *
 * A plain object answers to every name on Object.prototype, so a page
 * marking the word "constructor" would be handed Object's own constructor
 * function, find a truthy entry, and render a card with no term and no
 * definition in it. "toString" and "valueOf" do the same. A Map has no
 * inherited keys, so an unknown term is unknown.
 */
const TERMS = new Map(Object.entries(glossary.terms));

export default function Term({ id, children }) {
  const key = id || keyFor(
    // Children is a string in every ordinary use. Anything else, such as a
    // term that happens to carry code formatting, falls back to the id.
    typeof children === 'string' ? children : ''
  );
  const entry = TERMS.get(key);
  const here = useCurrentPage();

  const mark = useRef(null);
  const cardId = useId();
  const [at, setAt] = useState(null);

  const place = useCallback(() => {
    if (!mark.current) return;
    const box = mark.current.getBoundingClientRect();
    const middle = box.left + box.width / 2;
    const above = box.top > CARD / 2;
    setAt({
      left: Math.min(
        Math.max(middle, EDGE + CARD / 2),
        window.innerWidth - EDGE - CARD / 2
      ),
      top: above ? box.top - GAP : box.bottom + GAP,
      above,
    });
  }, []);

  const hide = useCallback(() => setAt(null), []);

  useEffect(() => {
    if (!at) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') {
        hide();
        if (mark.current) mark.current.focus();
      }
    };
    // Scrolling moves the word out from under a card that is fixed to the
    // viewport, so the card goes rather than drifting away from its term.
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', hide, { passive: true });
    window.addEventListener('resize', hide);
    return () => {
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', hide);
      window.removeEventListener('resize', hide);
    };
  }, [at, hide]);

  // An unknown key must not swallow the words. The page still reads
  // correctly, and the style check is what reports the missing entry.
  if (!entry) return <>{children}</>;

  // Not a pointer to the page being read. The link is an offer of more,
  // and on its own page there is no more: it would send a reader to the
  // top of what they are already in the middle of.
  const target = entry.more ? pageById.get(entry.more) : null;
  const more = target && here && here.id === target.id ? null : target;

  return (
    <>
      <button
        type="button"
        ref={mark}
        className={styles.mark}
        aria-expanded={at ? 'true' : 'false'}
        aria-describedby={at ? cardId : undefined}
        onPointerEnter={place}
        onPointerLeave={hide}
        onFocus={place}
        onBlur={hide}
        onClick={(event) => {
          event.preventDefault();
          if (at) hide();
          else place();
        }}
      >
        {children}
      </button>

      {at && createPortal(
        <span
          id={cardId}
          role="tooltip"
          className={styles.card}
          data-above={at.above ? 'true' : 'false'}
          style={{ left: `${at.left}px`, top: `${at.top}px` }}
          /* The card is reachable with the pointer so the onward link can
             be clicked: leaving the word to go to the link must not take
             the card away on the way. */
          onPointerEnter={place}
          onPointerLeave={hide}
        >
          <span className={styles.name}>{entry.term}</span>
          <span className={styles.says}>{entry.says}</span>
          {more && (
            <Link className={styles.more} to={more.url} onClick={hide}>
              More in {more.title}
            </Link>
          )}
        </span>,
        document.body
      )}
    </>
  );
}
