/**
 * Checks that every LeetCode link the manifest derives actually resolves.
 *
 * Not part of the build, and deliberately so. The slugs come from titles
 * this repository already holds, so nothing about a build depends on
 * LeetCode being reachable, and a build that fails because somebody else's
 * site is slow is a worse build. Run it by hand after adding problems, or
 * every few months to catch a renamed one:
 *
 *   npm run leetcode:verify
 *
 * It is paced on purpose. One request at a time with a gap between them,
 * because this is somebody else's server and a hundred and sixty-eight
 * parallel requests to check our own links would be rude. The whole run
 * takes a couple of minutes, which is the right price.
 *
 * A failure here is a broken link, not a broken site: the page still reads
 * fine, the button just goes somewhere that no longer exists. The fix is
 * usually one line in LEETCODE_SLUG_OVERRIDES in
 * generate-content-manifest.js.
 */

const https = require('https');
const path = require('path');

const manifest = require(path.resolve(__dirname, '../src/data/contentManifest.json'));

const BASE = 'https://leetcode.com/problems/';
const GAP_MS = 400;
const TIMEOUT_MS = 15000;

/** HEAD, because the page body is of no interest: only whether it is there. */
function check(slug) {
  return new Promise((resolve) => {
    const request = https.request(
      `${BASE}${slug}/`,
      { method: 'HEAD', timeout: TIMEOUT_MS },
      (response) => {
        response.resume();
        resolve(response.statusCode);
      }
    );
    request.on('timeout', () => {
      request.destroy();
      resolve('timeout');
    });
    request.on('error', (err) => resolve(err.code || 'error'));
    request.end();
  });
}

const wait = (ms) => new Promise((done) => setTimeout(done, ms));

async function main() {
  const pages = manifest.pages.filter((page) => page.leetcode);
  if (!pages.length) {
    console.log('[leetcode] no pages carry a link; nothing to check');
    return;
  }

  console.log(`[leetcode] checking ${pages.length} links, one at a time`);

  const broken = [];
  const unsure = [];

  for (const [index, page] of pages.entries()) {
    const status = await check(page.leetcode.slug);

    if (status === 200) {
      // nothing to say
    } else if (status === 404) {
      broken.push({ page, status });
    } else {
      // 403 is LeetCode deciding this looks automated, which says nothing
      // either way about the slug. Reported separately so a rate limit is
      // never mistaken for a dead link.
      unsure.push({ page, status });
    }

    if (index % 25 === 24) console.log(`[leetcode]   ${index + 1} checked`);
    await wait(GAP_MS);
  }

  for (const { page, status } of unsure) {
    console.log(
      `[leetcode] UNSURE ${status}  ${page.leetcode.slug}  (${page.title})`
    );
  }

  if (broken.length) {
    console.error(`\n[leetcode] ${broken.length} link(s) do not resolve:`);
    for (const { page } of broken) {
      console.error(`  ${page.id}\n    ${BASE}${page.leetcode.slug}/`);
    }
    console.error(
      '\nFix by adding the real slug to LEETCODE_SLUG_OVERRIDES in ' +
        'scripts/generate-content-manifest.js, keyed by problem number.'
    );
    process.exitCode = 1;
    return;
  }

  console.log(
    `[leetcode] OK: ${pages.length - unsure.length} resolved` +
      (unsure.length ? `, ${unsure.length} could not be checked` : '')
  );
}

main();
