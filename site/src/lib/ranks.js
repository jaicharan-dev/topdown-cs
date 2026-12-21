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
 * without clearing literally every page; verify-manifest-urls.js reads these
 * numbers straight out of this file and fails if the manifest ever shrinks
 * past the top one.
 *
 * Points are difficulty weighted (easy 1, medium 2, hard 3), so the ladder
 * rewards working through hard pages rather than collecting easy ones. Early
 * ranks are deliberately close together: the first few should arrive while
 * somebody is still deciding whether the site is worth their time.
 *
 * ---- Fifteen ranks, sized for the site this is going to be ----
 *
 * There were eight. The gaps grew the whole way up and the last two were
 * 150 and 165 points, around seventy pages each, so somebody who reached
 * Expert then worked for weeks with nothing to show for it. Meanwhile the
 * first rank arrived after five pages. The ladder rewarded most where it
 * was needed least and went quiet exactly where people give up.
 *
 * So seven ranks were inserted between the existing eight, as numbered
 * steps within the names that were already there, and the whole thing was
 * stretched to top out at 900. The longest gap is now 100 points.
 *
 * Two things about that 900 are worth knowing before anybody edits it.
 *
 * It is NOT sized for today. The site is 956 points, so Master currently
 * asks for 94% of everything. It is sized for roughly 1500, where it lands
 * near 60% and matches the share the old 600-of-920 Master asked for. Do
 * not "fix" this back down against today's total: the content is coming and
 * raising a threshold later is the one change that takes a rank away from
 * somebody who already earned it.
 *
 * It was also safe to do precisely once, which was now. Raising thresholds
 * demotes anybody above the old line and below the new one. The top of the
 * ladder was empty when this landed, so it cost nothing. After a real user
 * reaches Expert it costs trust, and the rule at the top of this comment
 * applies again with no exceptions.
 *
 * ---- The one rescale, kept for the record ----
 *
 * The old thresholds were raised once before, when a checkpoint stopped
 * being worth a flat point and started being worth its page's difficulty.
 * That was a correction rather than new content: the site went from 804
 * points to 920 without a word being written, so every threshold silently
 * became about 14% cheaper. Each was scaled by 920/804 and rounded.
 *
 * Do NOT rescale for ordinary publishing. The next hundred pages should
 * make Master closer, not keep it the same distance away forever.
 */

/**
 * How each family is drawn. `gradient` is the metallic ramp the rank's name
 * is painted with, light at the top, a darker band below centre, light again
 * at the baseline: that dark band is what makes letters read as metal rather
 * than as a coloured fade. It stays in the upper half of the range on
 * purpose, because a ramp with a genuinely dark middle looks better and is
 * much harder to read at 13px.
 *
 * `color` is the one flat value, for the places that need a single colour
 * rather than a fill: the ladder's notches and anything drawing a rank as
 * plain text.
 *
 * `stops` is the same metal again as three plain colours, because an SVG
 * gradient needs real stop elements and cannot be handed a CSS gradient
 * string. Light, mid, dark: the insignia leans on the dark end harder than
 * the text does, since a facet overlay has to have something to darken.
 */
export const METALS = {
  graphite: {
    stops: ['#eaeaf2', '#a6a6b2', '#63636f'],
    color: '#b4b4c0',
    gradient:
      'linear-gradient(180deg,#eaeaf2,#b6b6c2 48%,#90909c 70%,#dadae2)',
  },
  steel: {
    stops: ['#e4f2fc', '#a5c6de', '#577b93'],
    color: '#b8d2e8',
    gradient:
      'linear-gradient(180deg,#e4f2fc,#b8d4ea 48%,#92b6ce 70%,#d8eaf8)',
  },
  bronze: {
    stops: ['#fae3ca', '#d4a46b', '#875d33'],
    color: '#dcae7e',
    gradient:
      'linear-gradient(180deg,#fae3ca,#dcae7e 48%,#b8884e 70%,#f2d2ac)',
  },
  copper: {
    stops: ['#ffe0cd', '#e89872', '#9c5335'],
    color: '#eda482',
    gradient:
      'linear-gradient(180deg,#ffe0cd,#eda482 48%,#cc7a52 70%,#ffd0b4)',
  },
  silver: {
    stops: ['#ffffff', '#d2dae2', '#868e96'],
    color: '#dde3e9',
    gradient:
      'linear-gradient(180deg,#ffffff,#dde3e9 48%,#b4bcc4 70%,#f4f7fa)',
  },
  gold: {
    stops: ['#fff4c2', '#ebc868', '#9d7a16'],
    color: '#ecd188',
    gradient:
      'linear-gradient(180deg,#fff4c2,#ecd188 48%,#cfae44 70%,#f8e6ae)',
  },
  sapphire: {
    stops: ['#dcecfd', '#87bcf2', '#346aa4'],
    color: '#9cc8f5',
    gradient:
      'linear-gradient(180deg,#dcecfd,#9cc8f5 48%,#6aa5e4 70%,#c4ddfa)',
  },
  amethyst: {
    stops: ['#f6ebff', '#c79bf2', '#6d3da8'],
    color: '#cfaaf5',
    gradient:
      'linear-gradient(180deg,#f6ebff,#d4abf7 46%,#a87ae0 68%,#e8d4fb)',
  },
};

/**
 * `family` groups the numbered steps back under one name. The ladder draws a
 * notch per rank but a label per family, because fifteen words will not fit
 * across a bar and "Practitioner" twice in a row reads as a mistake.
 *
 * `insignia` names the mark, not the rank: the vocabulary is military on
 * purpose. Chevrons count up, then pips count under a fixed three chevrons,
 * then the shape changes outright to bars, then diamonds, then stars. A
 * reader can tell two neighbouring ranks apart at a glance, which is the
 * actual job, and adding a rank later means adding a stripe rather than
 * inventing a picture.
 */
export const RANKS = [
  { name: 'Beginner',       family: 'Beginner',     at: 0,   metal: 'graphite', insignia: 'chevron-1' },
  { name: 'Novice',         family: 'Novice',       at: 10,  metal: 'steel',    insignia: 'chevron-2' },
  { name: 'Apprentice I',   family: 'Apprentice',   at: 30,  metal: 'bronze',   insignia: 'chevron-3' },
  { name: 'Apprentice II',  family: 'Apprentice',   at: 60,  metal: 'bronze',   insignia: 'pip-1' },
  { name: 'Practitioner I', family: 'Practitioner', at: 100, metal: 'copper',   insignia: 'pip-2' },
  { name: 'Practitioner II',family: 'Practitioner', at: 150, metal: 'copper',   insignia: 'pip-3' },
  { name: 'Proficient I',   family: 'Proficient',   at: 210, metal: 'silver',   insignia: 'bar-1' },
  { name: 'Proficient II',  family: 'Proficient',   at: 280, metal: 'silver',   insignia: 'bar-2' },
  { name: 'Advanced I',     family: 'Advanced',     at: 355, metal: 'gold',     insignia: 'diamond-1' },
  { name: 'Advanced II',    family: 'Advanced',     at: 435, metal: 'gold',     insignia: 'diamond-2' },
  { name: 'Advanced III',   family: 'Advanced',     at: 520, metal: 'gold',     insignia: 'diamond-3' },
  { name: 'Expert I',       family: 'Expert',       at: 610, metal: 'sapphire', insignia: 'star-1' },
  { name: 'Expert II',      family: 'Expert',       at: 705, metal: 'sapphire', insignia: 'star-2' },
  { name: 'Expert III',     family: 'Expert',       at: 805, metal: 'sapphire', insignia: 'star-3' },
  { name: 'Master',         family: 'Master',       at: 900, metal: 'amethyst', insignia: 'master' },
].map((r) => ({ ...r, color: METALS[r.metal].color, gradient: METALS[r.metal].gradient }));

/**
 * The families in order, with how many ranks each covers, so the ladder can
 * lay one label across the stretch of bar it owns.
 */
export const RANK_FAMILIES = RANKS.reduce((acc, rank) => {
  const last = acc[acc.length - 1];
  if (last && last.family === rank.family) last.span += 1;
  else acc.push({ family: rank.family, span: 1, metal: rank.metal });
  return acc;
}, []);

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
