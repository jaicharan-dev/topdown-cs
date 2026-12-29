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
import homeTabs from '@site/src/data/homeTabs.json';
import { tabHref } from '@site/src/lib/homeTab';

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
  [...Object.keys(manifest.blocks), ...Object.keys(manifest.collections)].map(
    (block) => [block, block.replace(/\//g, '-')]
  )
);

/**
 * A block or a collection, whichever knows this key.
 *
 * The two have the same shape on purpose, label, group, pages, points and
 * the difficulty counts, so everything downstream can treat them alike. The
 * only difference is how the member pages are found, which is pagesInBlock's
 * problem rather than anybody else's.
 */
export function blockInfo(key) {
  return manifest.blocks[key] || manifest.collections[key] || null;
}

/** True for a curated list that borrows pages from another section. */
export function isCollection(key) {
  return Boolean(manifest.collections[key]);
}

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

/**
 * Every page in a block, in the order the sidebar shows them.
 *
 * A collection instead lists its pages by id, in reading order rather than
 * directory order, because its members come from three different folders
 * and their position numbers mean nothing next to each other.
 */
export function pagesInBlock(block) {
  const collection = manifest.collections[block];
  if (collection) {
    const byId = new Map(manifest.pages.map((page) => [page.id, page]));
    return collection.members.map((id) => byId.get(id)).filter(Boolean);
  }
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
/**
 * The five roadmaps, in the order the homepage puts its tabs in.
 *
 * Built from homeTabs.json rather than written out again, because that file
 * is the one scripts/verify-manifest-urls.js already checks every group
 * against, so a sixth roadmap cannot be added without this list knowing.
 *
 * A roadmap is a tab, and a tab holds one group or twelve: DSA is one, CS
 * Fundamentals is operating systems, networks, databases, object
 * orientation, design patterns and code tracing. Totals are summed over
 * whichever groups belong to it.
 */
export function roadmaps() {
  const byTab = new Map();

  for (const [tab, label] of Object.entries(homeTabs.tabs)) {
    byTab.set(tab, { tab, label, href: tabHref(tab), groups: [], pages: 0 });
  }

  for (const [group, tab] of Object.entries(homeTabs.byGroup)) {
    const entry = byTab.get(tab);
    if (!entry) continue;
    entry.groups.push(group);
    entry.pages += (manifest.groups[group] || {}).pages || 0;
  }

  return [...byTab.values()];
}

export function mapForGroup(group) {
  if (group === 'dsa') return { url: '/', label: 'DSA' };
  if (group === 'database-design') {
    return { url: '/?tab=db-design', label: 'DB Design' };
  }
  if (group === 'sd-essential' || group === 'sd-designs') {
    return { url: '/?tab=system-design', label: 'System Design' };
  }
  if (group === 'sql') return { url: '/?tab=sql', label: 'SQL' };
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
  // Collections chain among themselves and blocks among themselves, because
  // they are two parallel tracks through the same subject rather than one
  // sequence. Walking off the end of the theory should not drop you into
  // the questions.
  const family = manifest.collections[block] ? manifest.collections : manifest.blocks;
  const group = family[block]?.group;
  if (!group) return { prev: null, next: null };

  const keys = Object.keys(family)
    .filter((key) => family[key].group === group)
    .sort((a, b) => blockOrder(a) - blockOrder(b) || a.localeCompare(b));

  const at = keys.indexOf(block);
  const describe = (key) =>
    key ? { key, label: family[key].label, url: topicUrl(key) } : null;

  return {
    prev: at > 0 ? describe(keys[at - 1]) : null,
    next: at >= 0 && at < keys.length - 1 ? describe(keys[at + 1]) : null,
  };
}
