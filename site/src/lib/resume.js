/**
 * Where you were, and what to open next.
 *
 * The site already answers "what is next" inside a block: the list marks the
 * first unfinished page and the roadmap node opens the list. What it has
 * never answered is the same question from anywhere else. A reader who signs
 * in on a Tuesday lands on the homepage, sees four maps and nineteen blocks,
 * and has to remember where they were. That remembering is the moment a
 * session ends.
 *
 * So this works it out from the one thing that already knows: the history.
 *
 * The rule, in order:
 *
 *   1. The newest completion is where you were. The next page is the first
 *      unfinished page of that same block, because a block is a run of
 *      questions written to be met in order.
 *   2. If that block is finished, the next block in the same group, and the
 *      one after it. Only DSA has more than one block in a group, so
 *      elsewhere this runs out after one step, which is the honest answer:
 *      the site does not claim an order across unrelated subjects.
 *   3. If the group runs out, the first unfinished block anywhere, DSA
 *      first, since that is the section the homepage opens on.
 *   4. With no history at all, the same as 3 without the lookup: the first
 *      unfinished page of the first DSA block, which is where the site
 *      sends a new reader anyway.
 *
 * Deliberately NOT a streak, and deliberately not "you have not read since
 * Thursday". A reader who skips a weekend should come back to a site that is
 * glad to see them, which is the same reason streaks were taken out of
 * progressStore.
 */

import manifest from '@site/src/data/contentManifest.json';
import { pagesInBlock, siblingBlocks, topicUrl } from './topics';

const PAGES_BY_ID = new Map(manifest.pages.map((page) => [page.id, page]));

/**
 * Block keys in the order a reader meets them.
 *
 * DSA leads, and inside it the number in the directory name is the order,
 * which is the same thing the sidebar and siblingBlocks already read. After
 * DSA the groups are alphabetical, which is arbitrary but stable: these are
 * subjects with no order between them, and inventing one would be a claim
 * the site does not make anywhere else.
 */
const BLOCK_ORDER = (() => {
  const numberIn = (key) => {
    const match = /^(\d+)-/.exec(key.split('/').pop());
    return match ? Number(match[1]) : Number.MAX_SAFE_INTEGER;
  };
  const keys = Object.keys(manifest.blocks);
  const dsa = keys
    .filter((key) => manifest.blocks[key].group === 'dsa')
    .sort((a, b) => numberIn(a) - numberIn(b) || a.localeCompare(b));
  const rest = keys
    .filter((key) => manifest.blocks[key].group !== 'dsa')
    .sort((a, b) => a.localeCompare(b));
  return [...dsa, ...rest];
})();

/** Describes a block for the panel, or null for one the manifest lost. */
function describeBlock(key) {
  const block = manifest.blocks[key];
  if (!block) return null;
  return { key, label: block.label, url: topicUrl(key) };
}

/** The first page of this block that is not finished. */
function firstUnfinished(key, isDone) {
  return pagesInBlock(key).find((page) => !isDone(page.id)) || null;
}

/**
 * Works out the pair. Pure: give it the store and it tells you, so the panel
 * holds no logic of its own and this can be checked without a browser.
 *
 * Returns:
 *   last      the page most recently finished, or null
 *   lastAt    when, as the ISO string the history carries
 *   next      the page to open, or null when everything is finished
 *   nextBlock the block that page is in
 *   carryOn   true when `next` continues the same block as `last`, which is
 *             the difference between "carry on" and "start something new"
 *   allDone   every page on the site is finished
 */
export function resumeFor(store) {
  const completed = store?.completed || {};
  const isDone = (id) => Boolean(completed[id]);

  const lastRow = (store?.history || []).find((row) => PAGES_BY_ID.has(row.id));
  const last = lastRow ? PAGES_BY_ID.get(lastRow.id) : null;

  // The blocks to try, in order: the one just worked on, then its siblings,
  // then everything else. Duplicates are harmless; the first hit wins.
  const tried = [];
  if (last) {
    tried.push(last.block);
    let walk = siblingBlocks(last.block).next;
    while (walk) {
      tried.push(walk.key);
      walk = siblingBlocks(walk.key).next;
    }
  }
  tried.push(...BLOCK_ORDER);

  const seen = new Set();
  for (const key of tried) {
    if (seen.has(key)) continue;
    seen.add(key);
    const next = firstUnfinished(key, isDone);
    if (!next) continue;
    return {
      last,
      lastAt: lastRow ? lastRow.at : null,
      next,
      nextBlock: describeBlock(key),
      carryOn: Boolean(last) && key === last.block,
      allDone: false,
    };
  }

  return {
    last,
    lastAt: lastRow ? lastRow.at : null,
    next: null,
    nextBlock: null,
    carryOn: false,
    allDone: true,
  };
}
