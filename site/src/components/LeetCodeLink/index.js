/**
 * A way out to the problem this page is about.
 *
 * Reading a worked solution and solving the thing are different activities,
 * and the second one is the point. Until now a reader who wanted to try it
 * first had to go and find it, which is enough friction that most would not.
 *
 * ---- Where the link comes from ----
 *
 * Nowhere new. Every one of these pages is already titled with LeetCode's
 * number and LeetCode's own wording, "1. Two Sum", so the manifest derives
 * the slug from the title it already has and nothing is fetched from them to
 * build it. generate-content-manifest.js holds the rule and the one title it
 * gets wrong.
 *
 * ---- Why it looks like this ----
 *
 * The word and not the mark. Naming LeetCode is the only way to say where
 * this goes, and that is fair use of a name, but their logo and their orange
 * are not needed to say it and carrying them would start to look like a
 * badge of affiliation. So: our own pill, our own colours, their name in
 * plain text, and nothing anywhere that suggests this site is connected to
 * them.
 *
 * The link opens in a new tab, because the reader is in the middle of a page
 * here and the normal shape of this is to try it in one tab and read in the
 * other. `noopener` keeps the opened page from touching this one;
 * `noreferrer` means the reader's path through this site is not handed over
 * with the request.
 */

import React from 'react';
import { useDoc } from '@docusaurus/plugin-content-docs/client';
import manifest from '@site/src/data/contentManifest.json';
import pill from '@site/src/css/actionPill.module.css';

const LEETCODE_BASE = 'https://leetcode.com/problems/';

function ExternalMark() {
  return (
    <svg className={pill.icon} viewBox="0 0 16 16" aria-hidden="true">
      <path
        d="M6.5 3.5H3.5v9h9v-3"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M9.5 3.5h3v3M12.5 3.5L7.5 8.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function LeetCodeLink() {
  const { frontMatter, metadata } = useDoc();
  const contentId = frontMatter?.id || metadata?.id?.split('/').pop() || null;
  const page = contentId
    ? manifest.pages.find((entry) => entry.id === contentId)
    : null;

  // Only the DSA pages that are LeetCode problems have one. Tree Traversals
  // is a concept page, and nothing outside DSA is a question at all.
  if (!page?.leetcode) return null;

  return (
    <a
      className={pill.pill}
      href={`${LEETCODE_BASE}${page.leetcode.slug}/`}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Solve problem ${page.leetcode.number} on LeetCode, opens in a new tab`}>
      <span className={pill.label}>Solve on LeetCode</span>
      <ExternalMark />
    </a>
  );
}
