/**
 * Checks the LeetCode links the manifest derives. Offline, on purpose.
 *
 *   npm run leetcode:verify
 *
 * ---- Why this does not make a request ----
 *
 * It used to, and it could not work. LeetCode answers a plain HTTPS client
 * with 403 whatever you do: HEAD or GET, no User-Agent or an honest one,
 * one request or none before it. The giveaway is that a slug that does not
 * exist answers 403 as well, so the check could not tell a good link from a
 * dead one even in principle. Only a real browser gets through, and dressing
 * a script up as Chrome to get past a bot block is not something to put in a
 * repository.
 *
 * So this checks the thing that is actually ours to get wrong.
 *
 * ---- What is actually at risk ----
 *
 * The slug comes from the page's own title: lowercase, runs of anything else
 * become one hyphen. For a title that is only letters, digits and spaces
 * that is "lowercase and swap spaces for hyphens", and there is nothing in
 * it to get wrong. 160 of the 168 titles are exactly that.
 *
 * The risk is entirely in the other kind of title. Brackets, a question
 * mark, a roman numeral, a hyphen already in a word: those are where
 * LeetCode's own slug can diverge from the obvious one, and Pow(x, n) is
 * already proof that it does, since it is powx-n rather than pow-x-n.
 *
 * So the rule here is: a title with any character outside letters, digits
 * and spaces has to have been opened by a human and recorded below. The
 * failure this catches is somebody adding a problem with an awkward title
 * and the link silently pointing at nothing.
 */

const path = require('path');

const manifest = require(path.resolve(
  __dirname,
  '../src/data/contentManifest.json'
));

const BASE = 'https://leetcode.com/problems/';

/**
 * Slugs opened in a browser and seen to be the right problem.
 *
 * Every title with an awkward character is here, plus a random sample of
 * ordinary ones, which is what confirms the other half of the assumption:
 * that these titles are LeetCode's own wording and not a paraphrase. The
 * live pages head "78. Subsets" and "435. Non-overlapping Intervals",
 * matching this repository's titles down to the number.
 *
 * Add to this when you add a problem whose title is not plain.
 */
const VERIFIED = new Set([
  // the eight titles that are not just letters, digits and spaces
  'implement-trie-prefix-tree', //  208. Implement Trie (Prefix Tree)
  'n-queens', //                    51. N-Queens
  'non-overlapping-intervals', //  435. Non-overlapping Intervals
  'is-graph-bipartite', //         785. Is Graph Bipartite?
  'string-to-integer-atoi', //       8. String to Integer (atoi)
  'powx-n', //                      50. Pow(x, n)           the override
  'two-sum-ii-input-array-is-sorted', // 167. Two Sum II - Input Array Is Sorted
  'reverse-nodes-in-k-group', //    25. Reverse Nodes in k-Group
  // SQL 50's two awkward titles. These are not browser checked, because
  // LeetCode answers a script with 403 whatever it sends, which is the
  // reason this whole file is offline. They are vouched for differently:
  // both appear with these exact slugs in two independent copies of the
  // study plan, one of which kept the ?envType=study-plan-v2 query on its
  // links, so the URLs were taken from the plan rather than retyped.
  'friend-requests-ii-who-has-the-most-friends', // 602, the colon
  'find-users-with-valid-e-mails', //               1517, the hyphen in E-Mails
  // a sample of ordinary ones
  'two-sum',
  '3sum',
  'merge-k-sorted-lists',
  'best-time-to-buy-and-sell-stock',
  'binary-tree-maximum-path-sum',
  'serialize-and-deserialize-binary-tree',
  'maximum-depth-of-binary-tree',
  'majority-element',
  'subsets',
]);

/** A title that slugifies with no room for interpretation. */
const PLAIN_TITLE = /^[A-Za-z0-9 ]+$/;

/** What a slug may look like at all. */
const WELL_FORMED = /^[a-z0-9]+(-[a-z0-9]+)*$/;

function main() {
  const pages = manifest.pages.filter((page) => page.leetcode);
  if (!pages.length) {
    console.log('[leetcode] no pages carry a link; nothing to check');
    return;
  }

  const problems = [];
  const bySlug = new Map();
  let plain = 0;
  let vouched = 0;

  for (const page of pages) {
    const { slug, number } = page.leetcode;
    const name = page.title.replace(/^\d+\.\s*/, '');

    if (!WELL_FORMED.test(slug)) {
      problems.push(`malformed slug "${slug}" from "${page.title}"`);
      continue;
    }

    const seen = bySlug.get(slug);
    if (seen) {
      problems.push(
        `two pages share the slug "${slug}": ${seen} and ${page.id}`
      );
    } else {
      bySlug.set(slug, page.id);
    }

    if (VERIFIED.has(slug)) {
      vouched += 1;
    } else if (PLAIN_TITLE.test(name)) {
      plain += 1;
    } else {
      problems.push(
        `"${page.title}" has a character the slug rule can get wrong, and ` +
          `nobody has confirmed it.\n      Open ${BASE}${slug}/ and check it ` +
          `is problem ${number}.\n      If it is, add "${slug}" to VERIFIED ` +
          `in this file. If not, add the real slug to ` +
          `LEETCODE_SLUG_OVERRIDES in generate-content-manifest.js, keyed ` +
          `by ${number}.`
      );
    }
  }

  if (problems.length) {
    console.error(`[leetcode] ${problems.length} problem(s):`);
    for (const problem of problems) console.error(`  - ${problem}`);
    process.exitCode = 1;
    return;
  }

  console.log(
    `[leetcode] OK: ${pages.length} links. ` +
      `${vouched} opened and confirmed, ${plain} derived from titles that ` +
      `are letters, digits and spaces only.`
  );
}

main();
