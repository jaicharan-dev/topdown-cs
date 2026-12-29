/**
 * What the site keeps on a phone, and what it refuses to.
 *
 * The plugin's own service worker does one thing: it serves whatever is in
 * the precache list. That list is, by default, every file in the build,
 * which here is 63 MB. Nobody should download 63 MB to read a page on a
 * train, so the precache is cut back to almost nothing in
 * docusaurus.config.js and the real work happens here instead.
 *
 * The idea is that reading the site is what fills the cache. A reader who
 * has never opened the site cannot read it offline anyway, so there is no
 * point downloading it in advance. The first page they open puts the
 * scripts and the stylesheet in the cache, and every page after that costs
 * about 90 KB. Nothing is fetched that they were not going to fetch.
 *
 * Three kinds of request, three rules:
 *
 *   /assets/*   Cache first. These filenames carry a content hash, so a
 *               changed file is a changed name and a stale copy cannot
 *               happen. Never revalidated, which is also what _headers
 *               tells Cloudflare.
 *
 *   /img, /katex, /js
 *               Cache first as well, but these are NOT hashed, so they are
 *               held for a week rather than a month and a replacement is
 *               live soon enough.
 *
 *   pages       Network first with a four second patience, falling back to
 *               the cache. _headers says the HTML must never be held
 *               because it is what points at the hashed files, and this
 *               keeps that promise: online you always get the current page,
 *               offline you get the last one you were given.
 *
 * And one refusal: the search index is a single 19.7 MB file, larger than
 * every page of the site put together. It is never cached, so search does
 * not work with no signal. That is the trade, and it was taken knowingly.
 *
 * Only runs when offline mode is on, which by the strategies in the config
 * means a screen 996px or narrower, or the site installed as an app. A
 * laptop reader gets no service worker behaviour at all.
 */

/* eslint-disable no-restricted-globals */

import { registerRoute, setCatchHandler } from 'workbox-routing';
import { CacheFirst, NetworkFirst, NetworkOnly } from 'workbox-strategies';
import { ExpirationPlugin } from 'workbox-expiration';
import { CacheableResponsePlugin } from 'workbox-cacheable-response';

const DAY = 60 * 60 * 24;

/** The page shown for a page never opened before, with no signal. */
const OFFLINE_URL = '/offline.html';
const OFFLINE_CACHE = 'csf-offline-v1';

export default function swCustom({ debug, offlineMode }) {
  // A laptop is not carried onto a train. Leaving this off there also means
  // the stickiest thing on the site is not running where it is not wanted.
  if (!offlineMode) {
    if (debug) {
      console.log('[csf-sw] offline mode is off, no routes registered');
    }
    return;
  }

  const ours = (url) => url.origin === self.location.origin;

  // The fallback page, put in a cache of its own at install so nothing can
  // evict it. It cannot go through the plugin's precache, because the
  // plugin builds its own PrecacheController and workbox's matchPrecache
  // only ever looks at the default one.
  self.addEventListener('install', (event) => {
    event.waitUntil(
      caches
        .open(OFFLINE_CACHE)
        .then((cache) => cache.add(new Request(OFFLINE_URL, { cache: 'reload' })))
        .catch(() => undefined)
    );
  });

  // Take over the pages that are already open.
  //
  // Without this a worker does not control the page that registered it,
  // so a first visit would cache nothing but the list above and a reader
  // who opened one page and walked into a tunnel would lose it. The usual
  // danger of claiming, serving a half-updated set of files, does not
  // apply here: an updated worker waits until the reader presses the
  // reload prompt, so this only ever runs for a first install.
  self.addEventListener('activate', (event) => {
    event.waitUntil(self.clients.claim());
  });

  // First, and on its own, so no later rule can pick it up by accident.
  registerRoute(
    ({ url }) => ours(url) && url.pathname.startsWith('/search-index'),
    new NetworkOnly()
  );

  // Hashed for life.
  registerRoute(
    ({ url }) =>
      ours(url) &&
      url.pathname.startsWith('/assets/') &&
      !url.pathname.endsWith('.map'),
    new CacheFirst({
      cacheName: 'csf-assets-v1',
      plugins: [
        new CacheableResponsePlugin({ statuses: [0, 200] }),
        new ExpirationPlugin({
          // Roughly the shell plus sixty pages of chunks, with room over.
          maxEntries: 300,
          maxAgeSeconds: 30 * DAY,
          purgeOnQuotaError: true,
        }),
      ],
    })
  );

  // Not hashed: replacing one of these keeps its name, so a week.
  registerRoute(
    ({ url }) =>
      ours(url) &&
      (url.pathname.startsWith('/img/') ||
        url.pathname.startsWith('/katex/') ||
        url.pathname.startsWith('/js/')),
    new CacheFirst({
      cacheName: 'csf-static-v1',
      plugins: [
        new CacheableResponsePlugin({ statuses: [0, 200] }),
        new ExpirationPlugin({
          maxEntries: 80,
          maxAgeSeconds: 7 * DAY,
          purgeOnQuotaError: true,
        }),
      ],
    })
  );

  // The pages themselves. Sixty is about five megabytes at the average page
  // and well over a month of reading at the pace this site is meant for.
  registerRoute(
    ({ request, url }) => ours(url) && request.mode === 'navigate',
    new NetworkFirst({
      cacheName: 'csf-pages-v1',
      networkTimeoutSeconds: 4,
      plugins: [
        new CacheableResponsePlugin({ statuses: [0, 200] }),
        new ExpirationPlugin({
          maxEntries: 60,
          maxAgeSeconds: 30 * DAY,
          purgeOnQuotaError: true,
        }),
      ],
    })
  );

  // A page never opened, with no signal. Better than the browser's own
  // error, which tells a reader the site is down rather than that this one
  // page was never saved.
  setCatchHandler(async ({ request }) => {
    if (request.mode === 'navigate') {
      const page = await caches.match(OFFLINE_URL, {
        cacheName: OFFLINE_CACHE,
      });
      if (page) return page;
    }
    return Response.error();
  });

  if (debug) {
    console.log('[csf-sw] routes registered');
  }
}
