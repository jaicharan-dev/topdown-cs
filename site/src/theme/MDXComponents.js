/**
 * Components every .md page can use without importing them.
 *
 * Only for things that belong to the site rather than to one page. A
 * checkpoint qualifies: it is part of how the site records progress, and
 * requiring six import lines at the top of every long page would put the
 * machinery in the author's way.
 */

import MDXComponents from '@theme-original/MDXComponents';
import Checkpoint from '@site/src/components/Checkpoint';
import Term from '@site/src/components/Term';

export default {
  ...MDXComponents,
  Checkpoint,
  /* Marked terms are written <T>like this</T> in the pages. One letter
     because it goes inside sentences: an author reading a paragraph back
     should see the words, not the tag around them. */
  T: Term,
};
