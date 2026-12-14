/**
 * The block listing: which pages a roadmap node stands for, and where to
 * find them.
 *
 * A node on any of the four maps used to link to the first page of its
 * block. That is the right destination exactly once, the first time
 * somebody opens it, and wrong every time after: coming back to Two
 * Pointers on your fourth visit should not reopen Valid Palindrome. It also
 * gave the reader no way to reach the thirteenth question except by
 * clicking through the twelve before it.
 *
 * So a node opens the list instead, and the reader picks.
 */

import manifest from '@site/src/data/contentManifest.json';

/** Words a minute, for the estimate beside each page. */
const WPM = 200;

/**
 * Block keys are directory paths for DSA (`dsa/4-two-pointers`) and bare
 * names everywhere else (`cn-essential`). A slash in a query parameter has
 * to be escaped and comes out unreadable, so the url carries a flattened
 * form and this maps it back. Built from the manifest rather than written
 * down, so a new block needs no second edit.
 */
export const SLUG_FOR_BLOCK = new Map(
  Object.keys(manifest.blocks).map((block) => [block, block.replace(/\//g, '-')])
);

export const BLOCK_FOR_SLUG = new Map(
  [...SLUG_FOR_BLOCK].map(([block, slug]) => [slug, block])
);

/** Where a node should point. Empty for a block the manifest does not know. */
export function topicUrl(block) {
  const slug = SLUG_FOR_BLOCK.get(block);
  return slug ? `/topics?b=${slug}` : '';
}

/** The block a page url belongs to, for a node that names its first page. */
const BLOCK_BY_PAGE_URL = new Map(
  manifest.pages.map((page) => [page.url, page.block])
);

export function blockForPageUrl(url) {
  return BLOCK_BY_PAGE_URL.get(url) || '';
}

/**
 * The same thing, for a node that names its first page: gives the list url
 * and falls back to the page itself if the url stops resolving, so a typo
 * costs a nicety rather than the link.
 */
export function topicUrlForPage(url) {
  return topicUrl(blockForPageUrl(url)) || url;
}

/** Every page in a block, in the order the sidebar shows them. */
export function pagesInBlock(block) {
  return manifest.pages
    .filter((page) => page.block === block)
    .sort((a, b) => a.position - b.position);
}

/** Roughly how long a page takes to read. At least a minute, always. */
export function minutesFor(words) {
  return Math.max(1, Math.round((Number(words) || 0) / WPM));
}

/**
 * Which homepage tab a block belongs to, so the list can offer the way
 * back to the map it was reached from.
 */
export function mapForGroup(group) {
  if (group === 'dsa') return { url: '/', label: 'DSA' };
  if (group === 'database-design') {
    return { url: '/?tab=db-design', label: 'DB Design' };
  }
  if (group === 'sd-essential' || group === 'sd-designs') {
    return { url: '/?tab=system-design', label: 'System Design' };
  }
  if (group === 'sql') return { url: '/?tab=sql', label: 'SQL 50' };
  return { url: '/?tab=cs', label: 'CS Fundamentals' };
}

/**
 * The blocks either side of this one, so the end of a list is a step in a
 * path rather than a dead end.
 *
 * Only DSA and SQL have more than one block in their group, so everywhere
 * else this returns nothing and the page falls back to the link up to the
 * map. That is the honest answer rather than inventing an order across
 * unrelated subjects.
 *
 * Both of their block keys carry their own order in the directory name,
 * `dsa/4-two-pointers` and `sql/6-subqueries`, which is the same order the
 * sidebar uses. Reading the number off the key beats keeping a second list
 * in step with it, and it is why SQL's seven sections chained themselves
 * together here with no edit.
 */
function blockOrder(key) {
  const tail = key.split('/').pop();
  const match = /^(\d+)-/.exec(tail);
  return match ? Number(match[1]) : Number.MAX_SAFE_INTEGER;
}

export function siblingBlocks(block) {
  const group = manifest.blocks[block]?.group;
  if (!group) return { prev: null, next: null };

  const keys = Object.keys(manifest.blocks)
    .filter((key) => manifest.blocks[key].group === group)
    .sort((a, b) => blockOrder(a) - blockOrder(b) || a.localeCompare(b));

  const at = keys.indexOf(block);
  const describe = (key) =>
    key ? { key, label: manifest.blocks[key].label, url: topicUrl(key) } : null;

  return {
    prev: at > 0 ? describe(keys[at - 1]) : null,
    next: at >= 0 && at < keys.length - 1 ? describe(keys[at + 1]) : null,
  };
}
