/**
 * The rank ladder.
 *
 * Thresholds are absolute points, never a percentage of the site. That is the
 * whole point: publishing new pages must never demote somebody. With
 * percentages, a user sitting at Expert would silently drop to Advanced the
 * day we add a new block, which is the fastest way to make progress tracking
 * feel like a punishment.
 *
 * The cost of absolute thresholds is that they have to be kept in sight of the
 * content. The top rank is set below the current total so it is reachable
 * without clearing literally every page; verify-manifest-urls.js fails if the
 * manifest ever shrinks past it.
 *
 * Points are difficulty weighted (easy 1, medium 2, hard 3), so the ladder
 * rewards working through hard pages rather than collecting easy ones. Early
 * ranks are deliberately close together: the first few should arrive while
 * somebody is still deciding whether the site is worth their time.
 *
 * ---- The one rescale ----
 *
 * These numbers were raised once, when a checkpoint stopped being worth a
 * flat point and started being worth its page's difficulty. That was a
 * correction rather than new content: the site went from 804 points to 920
 * without a word being written, so every threshold silently became about
 * 14% cheaper and Master fell from 64.7% of the site to 56.5%.
 *
 * Adding content is supposed to make the ladder easier, because the pages
 * are really there and somebody has to read them. Revaluing content is not,
 * and leaving it would have handed out a free rank for work already done.
 * So each threshold was scaled by the same 920/804 and rounded back to a
 * round number. Every rank sits within half a percentage point of the share
 * of the site it asked for before:
 *
 *     Novice        10  ->   10      1.2% -> 1.1%
 *     Apprentice    40  ->   45      5.0% -> 4.9%
 *     Practitioner  90  ->  105     11.2% -> 11.4%
 *     Proficient   160  ->  185     19.9% -> 20.1%
 *     Advanced     250  ->  285     31.1% -> 31.0%
 *     Expert       380  ->  435     47.3% -> 47.3%
 *     Master       520  ->  600     64.7% -> 65.2%
 *
 * Novice stays at 10 on purpose. Scaling says 11, and the point of that
 * rank is that it arrives before anybody has decided anything.
 *
 * Do NOT rescale for ordinary publishing. The next hundred pages should
 * make Master closer, not keep it the same distance away forever.
 */

export const RANKS = [
  { name: 'Beginner', at: 0, color: 'var(--csf-rank-beginner)' },
  { name: 'Novice', at: 10, color: 'var(--csf-rank-novice)' },
  { name: 'Apprentice', at: 45, color: 'var(--csf-rank-apprentice)' },
  { name: 'Practitioner', at: 105, color: 'var(--csf-rank-practitioner)' },
  { name: 'Proficient', at: 185, color: 'var(--csf-rank-proficient)' },
  { name: 'Advanced', at: 285, color: 'var(--csf-rank-advanced)' },
  { name: 'Expert', at: 435, color: 'var(--csf-rank-expert)' },
  { name: 'Master', at: 600, color: 'var(--csf-rank-master)' },
];

/** The highest rank whose threshold the points have reached. */
export function rankFor(points) {
  const safe = Number(points) || 0;
  let current = RANKS[0];
  let index = 0;
  for (let i = 0; i < RANKS.length; i += 1) {
    if (safe >= RANKS[i].at) {
      current = RANKS[i];
      index = i;
    }
  }
  return { ...current, index };
}

/**
 * Where the user stands between their rank and the next one, for a progress
 * bar. At the top rank there is no next, and `percent` is 100 rather than 0 so
 * the bar reads as finished rather than empty.
 */
export function rankProgress(points) {
  const safe = Number(points) || 0;
  const rank = rankFor(safe);
  const next = RANKS[rank.index + 1] || null;

  if (!next) {
    return { rank, next: null, pointsIntoRank: 0, pointsNeeded: 0, percent: 100 };
  }

  const span = next.at - rank.at;
  const into = safe - rank.at;
  return {
    rank,
    next,
    pointsIntoRank: into,
    pointsNeeded: next.at - safe,
    percent: span > 0 ? Math.min(100, Math.round((into / span) * 100)) : 100,
  };
}

/** The top threshold, so the manifest check can assert it stays reachable. */
export const TOP_RANK_POINTS = RANKS[RANKS.length - 1].at;
