/**
 * Which flowchart a page belongs to, so Home can go back to that one.
 *
 * A reader working through SQL who presses Home wants the SQL map, not the
 * DSA map that happens to be the tab the homepage opens on. Sending them to
 * the first flowchart means they then have to find their way back to where
 * they already were, which is the opposite of what the button is for.
 *
 * The table lives in src/data/homeTabs.json rather than here because
 * scripts/verify-manifest-urls.js reads it too, and a plain JSON file is
 * something both an ES module and a CommonJS script can open. It is written
 * by hand, unlike the other files in that directory: when a tab is added to
 * TABS in src/pages/index.js, its groups belong here as well, and the
 * verifier fails the moment a manifest group has no entry.
 *
 * An unmapped group falls back to the bare homepage, which is exactly where
 * the wordmark already goes, so the worst case is the behaviour we have now
 * rather than a wrong destination.
 */

import homeTabs from '@site/src/data/homeTabs.json';

export const HOME_TABS = homeTabs.tabs;

/**
 * Where a tab lives.
 *
 * The default tab is what a bare `/` opens, so naming it in the query would
 * be a longer way of writing the same URL. The homepage strips it from the
 * address bar anyway when that tab is selected.
 */
export function tabHref(tab) {
  if (!tab || tab === homeTabs.default) return '/';
  return `/?tab=${tab}`;
}

/** Where Home should point for a manifest page, or null for anywhere else. */
export function homeHrefFor(page) {
  return tabHref(page ? homeTabs.byGroup[page.group] : null);
}

/** What the button is called from here, for a screen reader and the tooltip. */
export function homeLabelFor(page) {
  const tab = page ? homeTabs.byGroup[page.group] : null;
  const label = tab ? homeTabs.tabs[tab] : null;
  return label ? `Back to the ${label} flowchart` : 'Back to the flowcharts';
}
