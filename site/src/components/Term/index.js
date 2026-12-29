/**
 * A technical term, marked in the text, explained on demand.
 *
 * Written in a page as <T>method signature</T>. The key into the glossary
 * is derived from the words themselves, so the common case needs nothing
 * but the tag; a surface form that does not match, such as a plural or a
 * phrase, passes one: <T id="method-signature">signatures</T>.
 *
 * ---- One way in, and it is a click ----
 *
 * This opened on hover as well, and the two fought. Hover set the card
 * open, so the click that followed found it open and closed it, with the
 * pointer still on the word and hover unable to fire again: the reader
 * clicked three times to see a card once and watched it blink. On a phone
 * it was worse than that. A tap fires the hover event first and the click
 * straight after, so every tap opened the card and shut it in the same
 * gesture, and the feature did not work on a phone at all.
 *
 * So a click, and nothing else. One thing decides whether the card is
 * open, a phone and a laptop behave the same way, and Enter and Space come
 * free with the button. The dotted underline and the help cursor are the
 * invitation.
 *
 * ---- Why the card is positioned by hand ----
 *
 * The obvious version is a CSS-only popup placed against the marked word.
 * It breaks at both ends of a line: a term near the right edge of the
 * column pushes a 260px card off the page, and a term in the first line of
 * a section puts it behind the sticky navbar. So the card is placed from
 * the marker's own rectangle, clamped so it cannot hang off either edge.
 *
 * It is placed in page coordinates, not window ones, and that is the whole
 * trick to it following the word. Pinned to the window the card stood
 * still while the text moved, so the old code hid it on the first pixel of
 * scroll rather than let it drift off its term, which meant a reader who
 * nudged the page lost the card. Pinned to the page it is carried along
 * with the paragraph by the browser, for nothing: no scroll handler, no
 * recalculating on every frame, and none of the lag that repositioning a
 * fixed card would have had on a fast scroll.
 *
 * It is rendered through a portal into the body, which is not decoration.
 * This site puts a transform on `article` and on the markdown wrapper, and
 * a transform makes that element the containing block for what is
 * positioned inside it, so a card left where it is written is placed
 * against the article rather than against the page. Measured on the built
 * page: a card for a term in the middle of the screen landed 292 pixels
 * above the top of it and 64 past the right edge. The body is static and
 * untransformed, checked, so coordinates handed to it are page ones.
 *
 * ---- Why a button ----
 *
 * It has to be reachable without a mouse, and a <span> with a click
 * handler is not. A button carries the keyboard behaviour and the
 * announcement for free; the styling takes the button chrome away again.
 *
 * One gap worth knowing about. The portal puts the card at the end of the
 * body, so Tab from the word goes to the next thing in the article rather
 * than into the card, and the onward link at the bottom of it cannot be
 * reached by keyboard. The definition itself is announced through
 * aria-describedby, so what the card is for still works; it is the extra
 * link that is mouse and touch only.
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
  const card = useRef(null);
  const cardId = useId();
  const [at, setAt] = useState(null);

  /* Clamped against the window and then shifted into page coordinates.
     The clamp belongs in window terms because what it is avoiding is the
     card hanging off the side of the screen; the scroll offsets at the end
     are what make the result stick to the paragraph instead of the glass.

     Which side of the word the card sits on is decided here and then left
     alone. Recomputing it while the page scrolled would have the card
     jumping from above the word to below it mid-scroll, which is a worse
     thing to watch than a card that calmly leaves the top of the screen. */
  const place = useCallback(() => {
    if (!mark.current) return;
    const box = mark.current.getBoundingClientRect();
    const middle = box.left + box.width / 2;
    const above = box.top > CARD / 2;
    setAt({
      left:
        Math.min(
          Math.max(middle, EDGE + CARD / 2),
          window.innerWidth - EDGE - CARD / 2
        ) + window.scrollX,
      top: (above ? box.top - GAP : box.bottom + GAP) + window.scrollY,
      above,
    });
  }, []);

  const hide = useCallback(() => setAt(null), []);

  /* Nothing here listens for scroll. The card is in page coordinates and
     travels with the paragraph on its own.

     Three ways out instead, all of them something the reader did on
     purpose: Escape, a press anywhere that is not the word or the card, or
     moving the keyboard focus out of both. The press is watched on the way
     down the tree so that a handler further in cannot swallow it, and it
     is pointerdown rather than click so the card is gone before whatever
     was clicked begins. Pressing the word itself is excluded here and
     handled by the button's own click, which toggles: excluded in both
     places and it would close and reopen in one press.

     A press on another term reaches this listener as an outside press, so
     the open card closes as the new one opens and two are never up. */
  useEffect(() => {
    if (!at) return undefined;

    const ours = (node) =>
      (mark.current && mark.current.contains(node)) ||
      (card.current && card.current.contains(node));

    const onKey = (event) => {
      if (event.key === 'Escape') {
        hide();
        if (mark.current) mark.current.focus();
      }
    };
    const onPress = (event) => {
      if (!ours(event.target)) hide();
    };
    const onFocusIn = (event) => {
      if (!ours(event.target)) hide();
    };

    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPress, true);
    document.addEventListener('focusin', onFocusIn);
    // Re-placed rather than hidden: the word has moved, not gone.
    window.addEventListener('resize', place);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPress, true);
      document.removeEventListener('focusin', onFocusIn);
      window.removeEventListener('resize', place);
    };
  }, [at, hide, place]);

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
          ref={card}
          role="tooltip"
          className={styles.card}
          data-above={at.above ? 'true' : 'false'}
          style={{ left: `${at.left}px`, top: `${at.top}px` }}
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
