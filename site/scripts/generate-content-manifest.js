/**
 * Builds a canonical inventory of every doc page: src/data/contentManifest.json
 *
 * This is the single source of truth for "what does the site contain", used by
 * progress tracking, completion percentages and difficulty weighting. Every
 * page is keyed by its frontmatter `id`, which is stable across renames of the
 * title or the heading, unlike the URL.
 *
 * It also acts as a content linter: a page with a missing or duplicate `id`,
 * or an unrecognised difficulty, fails the build. That is deliberate. Progress
 * records point at these ids, so a silent gap here would mean a user's history
 * quietly detaching from the page it belongs to.
 *
 * Deliberately no timestamp in the output: the file is committed, and a
 * regenerated date would make it show up as modified after every `npm start`.
 * Same reasoning as generate-dsa-stats.js.
 */

const fs = require('fs');
const path = require('path');

const docsDir = path.resolve(__dirname, '../docs');
const outDir = path.resolve(__dirname, '../src/data');
const outFile = path.join(outDir, 'contentManifest.json');

const ROUTE_BASE = '/docs';

/** Difficulty weights. A harder page is worth more toward a rank. */
const POINTS = { easy: 1, medium: 2, hard: 3 };

/**
 * Collections: a named reading list that spans directories.
 *
 * A block is a folder, so a page belongs to exactly one. That is the right
 * model for almost everything here and the wrong one for SQL theory, where
 * ten of the pages a SQL reader needs are sitting in DBMS Essential and
 * DBMS Additional because that is also where a DBMS reader needs them.
 *
 * Copying those pages into docs/sql would be the obvious fix and would
 * break the thing that makes this worth doing. Progress is stored against
 * a page id, so one page read anywhere counts everywhere; a copy is a
 * second id, and then the same page read in DBMS stays unread in SQL. The
 * point of this is that somebody can work through the SQL part of DBMS
 * from the SQL tab and have it count in both places, so the pages must
 * stay single and be *referenced* twice.
 *
 * Hence a collection: a label and an ordered list of page ids, resolved
 * against the manifest at generation time so a typo or a renamed page
 * fails the build rather than quietly drawing an empty node. It behaves
 * like a block for the map and the topic list and moves nothing on disk.
 *
 * The seven below divide SQL theory by the question it answers, and each
 * one hangs off the map beside the section of questions that needs it.
 * Order inside a collection is reading order, not directory order.
 */
const COLLECTIONS = {
  'sql-theory/1-query-mechanics': {
    label: 'Query Mechanics',
    group: 'sql',
    pages: [
      '6-sql-query-execution-order',
      '4-where-vs-having',
      '5-sql-join-types',
    ],
  },
  'sql-theory/2-nulls-and-duplicates': {
    label: 'NULL and Duplicates',
    group: 'sql',
    pages: [
      '1-null-and-three-valued-logic',
      '8-distinct-and-duplicates',
      '2-primary-unique-foreign-key',
    ],
  },
  'sql-theory/3-shaping-results': {
    label: 'Shaping Results',
    group: 'sql',
    pages: [
      '7-case-and-conditional-aggregation',
      '4-set-operators',
    ],
  },
  'sql-theory/4-text-and-dates': {
    label: 'Text and Dates',
    group: 'sql',
    pages: [
      '9-string-functions',
      '5-dates-and-times',
    ],
  },
  'sql-theory/5-window-functions': {
    label: 'Window Functions',
    group: 'sql',
    pages: [
      '2-window-functions',
      '3-lag-lead-and-frames',
      '23-rank-vs-dense-rank-vs-row-number',
    ],
  },
  'sql-theory/6-subquery-forms': {
    label: 'Subquery Forms',
    group: 'sql',
    pages: [
      '25-cte-vs-subquery',
      '26-recursive-cte-use-cases',
      '22-second-highest-salary-without-limit',
      '24-employees-earning-more-than-manager',
      '27-views-vs-materialized-views',
    ],
  },
  'sql-theory/7-query-performance': {
    label: 'Query Performance',
    group: 'sql',
    pages: [
      '6-sargability',
      '17-database-indexes-internal-data-structures',
      '19-clustered-vs-nonclustered-indexes',
      '20-when-not-to-index',
      '21-composite-index-column-order',
      '28-debugging-and-optimizing-slow-queries',
    ],
  },

  // ---- DB Design ----
  //
  // The six case studies each re-derive the same handful of techniques:
  // reservations appear in all six, ledgers in five, idempotency in four.
  // None of those had a page. Eight are new here; the other eighteen were
  // already written in DBMS and are referenced rather than copied, so a
  // reader working through the DBMS side sees it counted in both places.
  'db-theory/1-modelling-the-schema': {
    label: 'Modelling the Schema',
    group: 'database-design',
    pages: [
      '12-er-diagrams-entities-attributes-relationships',
      '1-surrogate-and-natural-keys',
      '7-normalization-concept-and-purpose',
      '8-normalization-3nf-example',
      '9-bcnf-vs-3nf',
      '10-denormalization-use-cases-risks',
    ],
  },
  'db-theory/2-money-and-ledgers': {
    label: 'Money and Ledgers',
    group: 'database-design',
    pages: [
      '2-representing-money',
      '3-double-entry-ledgers',
      '34-isolation-levels-read-committed-vs-serializable',
    ],
  },
  'db-theory/3-state-and-workflow': {
    label: 'State and Workflow',
    group: 'database-design',
    pages: [
      '4-state-machines-in-the-schema',
      '6-the-outbox-pattern',
      '35-crash-recovery-and-idempotency',
    ],
  },
  'db-theory/4-contention-and-locking': {
    label: 'Contention and Locking',
    group: 'database-design',
    pages: [
      '13-isolation-levels-and-anomalies',
      '14-dirty-read-nonrepeatable-read-phantom-read',
      '16-optimistic-vs-pessimistic-locking',
      '15-deadlocks-detection-handling-prevention',
      '5-reservations-and-holds',
    ],
  },
  'db-theory/5-reads-and-scale': {
    label: 'Reads and Scale',
    group: 'database-design',
    pages: [
      '17-database-indexes-internal-data-structures',
      '19-clustered-vs-nonclustered-indexes',
      '21-composite-index-column-order',
      '20-when-not-to-index',
      '8-proximity-search',
      '27-views-vs-materialized-views',
      '7-derived-values-and-caches',
      '32-database-replication-vs-sharding',
      '33-shard-keys-and-hotspot-pitfalls',
    ],
  }
};

/**
 * Human labels for the top-level blocks, matching the cards on the homepage
 * so the two never disagree. Anything not listed falls back to a title-cased
 * directory name.
 */
const BLOCK_LABELS = {
  'oop-essential': 'OOP Essential',
  'oop-additional': 'OOP Additional',
  'dbms-essential': 'DBMS Essential',
  'dbms-additional': 'DBMS Additional',
  'os-essential': 'OS Essentials',
  'os-additional': 'OS Additional',
  'os-problems': 'OS Problems',
  'cn-essential': 'CN Essential',
  'cn-additional': 'CN Additional',
  'cn-problems': 'CN Problems',
  'design-patterns': 'Design Patterns',
  'code-tracing': 'Code Tracing',
  'database-design': 'DB Design',
  'sd-essential': 'System Design Essential',
  'sd-designs': 'System Design Questions',
  dsa: 'DSA',
  sql: 'SQL',
};

function titleCase(dirName) {
  return dirName
    .replace(/^\d+-/, '')
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

/** Every .md file under docs, as paths relative to docs/, forward-slashed. */
function walk(dir, acc = [], base = dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, acc, base);
    } else if (entry.name.endsWith('.md') || entry.name.endsWith('.mdx')) {
      acc.push(path.relative(base, full).split(path.sep).join('/'));
    }
  }
  return acc;
}

/** Minimal frontmatter reader: these files are generated by us, not arbitrary. */
function frontmatter(text) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  if (!match) return {};
  const out = {};
  for (const line of match[1].split(/\r?\n/)) {
    const kv = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(line);
    if (kv) out[kv[1]] = kv[2].trim().replace(/^["']|["']$/g, '');
  }
  return out;
}

/**
 * The checkpoints a page declares, in the order they appear in it.
 *
 * Authored rather than derived: see src/components/Checkpoint. The id is
 * what a progress record points at, so it is held to the same standard as a
 * page id, and a page that repeats one fails the build rather than quietly
 * merging two save points into one.
 *
 * A deliberately small regex over our own files, same as the frontmatter
 * reader above. These pages are generated and reviewed by us, not supplied
 * by anybody else, so a parser would be answering a question nobody asked.
 */
const CHECKPOINT_PATTERN = /<Checkpoint\s+([^>]*?)\/>/g;
const ATTR_PATTERN = /([a-zA-Z]+)\s*=\s*"([^"]*)"/g;

function checkpointsIn(text, relPath, problems) {
  const out = [];
  const seen = new Set();

  for (const match of text.matchAll(CHECKPOINT_PATTERN)) {
    const attrs = {};
    for (const attr of match[1].matchAll(ATTR_PATTERN)) attrs[attr[1]] = attr[2];

    const id = (attrs.id || '').trim();
    if (!id) {
      problems.push(`checkpoint without an id: ${relPath}`);
      continue;
    }
    if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) {
      problems.push(
        `checkpoint id "${id}" in ${relPath} is not lowercase-kebab-case`
      );
      continue;
    }
    if (seen.has(id)) {
      problems.push(`duplicate checkpoint id "${id}" in ${relPath}`);
      continue;
    }
    seen.add(id);
    out.push({ id, label: (attrs.label || '').trim() });
  }

  return out;
}

/**
 * Which LeetCode problem a DSA page is, worked out from its own title.
 *
 * Every one of these pages is already titled with LeetCode's number and
 * LeetCode's wording, "1. Two Sum", so the mapping is in the repository
 * already and nothing has to be fetched from them to build it.
 *
 * Lowercase, runs of anything else become one hyphen. That is LeetCode's
 * own rule and it holds for every title here, parentheses, question marks,
 * roman numerals and all: "Implement Trie (Prefix Tree)" lands on
 * implement-trie-prefix-tree and "Is Graph Bipartite?" on
 * is-graph-bipartite.
 *
 * The exceptions are a table rather than a cleverer rule. A rule smart
 * enough for `Pow(x, n)` is a rule that will be wrong in some new way on
 * the next odd title, and this way the failure is one line to fix.
 */
const LEETCODE_SLUG_OVERRIDES = {
  // "Pow(x, n)": no space before the x, so the bracket does not separate.
  50: 'powx-n',
};

function leetcodeSlug(name) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function leetcodeFor(group, title) {
  if (group !== 'dsa' && group !== 'sql') return null;
  // A page with no number is not a LeetCode problem. Tree Traversals is the
  // only one, and it is a concept page rather than a question.
  const match = /^(\d+)\.\s*(.+)$/.exec(title);
  if (!match) return null;
  const number = Number(match[1]);
  return {
    number,
    slug: LEETCODE_SLUG_OVERRIDES[number] || leetcodeSlug(match[2]),
  };
}

/** `sidebar-medium` -> `medium`. */
function difficultyOf(sidebarClassName) {
  if (!sidebarClassName) return null;
  const m = /^sidebar-(easy|medium|hard)$/.exec(sidebarClassName.trim());
  return m ? m[1] : null;
}

/**
 * Docusaurus strips a leading number prefix from DIRECTORY names when it
 * builds a route, so `docs/dsa/9-trees/...` is served at `/docs/dsa/trees/...`.
 * The file name is a different matter: an explicit frontmatter `id` overrides
 * the last path segment, and ours keep their prefixes, so `4-crc-computation`
 * stays as written.
 *
 * The two patterns below are copied verbatim from Docusaurus so the rule does
 * not drift: plugin-content-docs/src/numberPrefix.ts. The first is a date and
 * version guard that skips stripping altogether, which is why `16-1d-dp` keeps
 * its prefix (`16-1` looks like a version) while `9-trees` loses its own.
 * Approximating this was wrong twice; do not hand-simplify it.
 *
 * Deriving the route rather than reading Docusaurus's own route table is
 * deliberate: the manifest is generated BEFORE the build, so that table does
 * not exist yet. scripts/verify-manifest-urls.js closes the loop by comparing
 * every url against the real routes once a build has run.
 */
const IGNORED_PREFIX_PATTERN = /^\d+[-_.]\d+/;
const NUMBER_PREFIX_PATTERN = /^(\d+)\s*[-_.]+\s*([^-_.\s].*)$/;

function stripNumberPrefix(segment) {
  if (IGNORED_PREFIX_PATTERN.test(segment)) return segment;
  const match = NUMBER_PREFIX_PATTERN.exec(segment);
  return match ? match[2] : segment;
}

function routeFor(relPath, id) {
  const segments = relPath.replace(/\.mdx?$/, '').split('/');
  segments.pop(); // the file name is replaced by the frontmatter id
  return [ROUTE_BASE, ...segments.map(stripNumberPrefix), id].join('/');
}

/**
 * DSA and SQL pages live one level deeper, under a category directory, so
 * each category is its own block while the whole thing is one group.
 */
const NESTED_GROUPS = ['dsa', 'sql'];

function locate(relPath) {
  const parts = relPath.split('/');
  if (parts.length < 2) return { group: '(root)', block: '(root)' };
  if (NESTED_GROUPS.includes(parts[0]) && parts.length > 2) {
    return { group: parts[0], block: `${parts[0]}/${parts[1]}` };
  }
  return { group: parts[0], block: parts[0] };
}

/** DSA categories carry their label in _category_.json; other blocks do not. */
function blockLabel(block) {
  if (BLOCK_LABELS[block]) return BLOCK_LABELS[block];
  const categoryFile = path.join(docsDir, block, '_category_.json');
  if (fs.existsSync(categoryFile)) {
    try {
      const raw = fs.readFileSync(categoryFile, 'utf8').replace(/^\uFEFF/, '');
      const parsed = JSON.parse(raw.trim());
      if (parsed.label) return parsed.label;
    } catch (err) {
      // fall through to the derived label
    }
  }
  return titleCase(block.split('/').pop());
}

function generate() {
  if (!fs.existsSync(docsDir)) {
    throw new Error(`[content-manifest] docs directory not found: ${docsDir}`);
  }

  const problems = [];
  const seen = new Map();
  const pages = [];

  for (const relPath of walk(docsDir)) {
    const text = fs.readFileSync(path.join(docsDir, relPath), 'utf8');
    const fm = frontmatter(text);
    const { group, block } = locate(relPath);

    const id = fm.id;
    if (!id) {
      problems.push(`missing frontmatter id: ${relPath}`);
      continue;
    }
    if (seen.has(id)) {
      problems.push(`duplicate id "${id}": ${seen.get(id)} and ${relPath}`);
      continue;
    }
    seen.set(id, relPath);

    const difficulty = difficultyOf(fm.sidebar_class_name);
    if (!difficulty) {
      problems.push(
        `missing or unrecognised sidebar_class_name: ${relPath} ` +
          `(got ${JSON.stringify(fm.sidebar_class_name || null)})`
      );
      continue;
    }

    const checkpoints = checkpointsIn(text, relPath, problems);

    // Roughly how long the page is, so a card can say "about 20 minutes"
    // rather than making somebody open a nine thousand word page to find
    // out. Counted on the body with the frontmatter removed, and stored
    // rather than derived at render time because the pages are not
    // shipped to the browser, only this file is.
    const words = text
      .replace(/^---[\s\S]*?\n---/, '')
      .split(/\s+/)
      .filter(Boolean).length;

    // A checkpoint is worth its page's difficulty weight; a page without
    // checkpoints is worth that weight once.
    //
    // Two corrections, a year apart. The first: the Splitwise page, twelve
    // thousand words and about an hour, scored two points, the same as any
    // other medium page and twice a seven hundred word Two Sum. Counting
    // checkpoints fixed the gross version of that.
    //
    // The second is this one. `checkpoints.length || POINTS[difficulty]`
    // reads as a sensible fallback and is actually a cliff: the difficulty
    // weight stops applying the moment a page has checkpoints, so a hard
    // design and an easy one with five checkpoints each scored the same.
    // That contradicts the line above POINTS, which says a harder page is
    // worth more toward a rank. Multiplying restores it.
    //
    // Only sixteen pages carry checkpoints, the six DB Design questions and
    // the ten System Design ones, so this moves exactly the two sections
    // whose pages are an hour of reading apiece and nothing else. DB Design
    // goes from 3.9% of the site's points to 7.3% against a 6.6% share of
    // its words, and System Design from 9.3% to 16.8%. DSA comes down from
    // 39.9% to 34.9% by dilution rather than by being penalised.
    //
    // summarise() in progressStore scores a part-read page as its ticked
    // checkpoints, so it multiplies by the same weight from manifest.weights.
    // The two have to agree or the ladder cannot reach 100%: totalPoints
    // would count the weighted figure while completedPoints counted raw
    // ticks, and the bar would stop at 804 of 920 with every page read.
    const page = {
      id,
      group,
      block,
      title: fm.title || id,
      difficulty,
      points: (checkpoints.length || 1) * POINTS[difficulty],
      position: Number(fm.sidebar_position) || 0,
      words,
      url: routeFor(relPath, id),
    };
    // Omitted entirely on a page without them, rather than carried as an
    // empty array on all 332: this file is imported into every bundle.
    if (checkpoints.length) page.checkpoints = checkpoints;

    // Same reasoning: only the pages that are LeetCode problems carry it.
    const leetcode = leetcodeFor(group, page.title);
    if (leetcode) page.leetcode = leetcode;

    pages.push(page);
  }

  if (problems.length) {
    throw new Error(
      `[content-manifest] ${problems.length} content problem(s), refusing to ` +
        `write a manifest that progress records would key on:\n  ` +
        problems.join('\n  ')
    );
  }

  pages.sort(
    (a, b) =>
      a.group.localeCompare(b.group) ||
      a.block.localeCompare(b.block) ||
      a.position - b.position ||
      a.id.localeCompare(b.id)
  );

  const tally = () => ({ pages: 0, points: 0, easy: 0, medium: 0, hard: 0 });
  const blocks = {};
  const groups = {};
  const difficulties = { easy: 0, medium: 0, hard: 0 };
  let totalPoints = 0;

  for (const page of pages) {
    blocks[page.block] = blocks[page.block] || {
      ...tally(),
      group: page.group,
      label: blockLabel(page.block),
    };
    groups[page.group] = groups[page.group] || {
      ...tally(),
      label: BLOCK_LABELS[page.group] || titleCase(page.group),
    };
    for (const bucket of [blocks[page.block], groups[page.group]]) {
      bucket.pages += 1;
      bucket.points += page.points;
      bucket[page.difficulty] += 1;
    }
    difficulties[page.difficulty] += 1;
    totalPoints += page.points;
  }

  // Resolve the collections against the pages we just read. An id that
  // does not exist is a build failure rather than a silently short list,
  // because the failure mode otherwise is a node on the map whose progress
  // bar is quietly wrong and nobody notices for a month.
  const byId = new Map(pages.map((page) => [page.id, page]));
  const collections = {};
  for (const [key, spec] of Object.entries(COLLECTIONS)) {
    const missing = spec.pages.filter((id) => !byId.has(id));
    if (missing.length) {
      throw new Error(
        `[content-manifest] collection "${key}" names ${missing.length} ` +
          `page(s) that do not exist: ${missing.join(', ')}`
      );
    }
    const members = spec.pages.map((id) => byId.get(id));
    collections[key] = {
      label: spec.label,
      group: spec.group,
      pages: members.length,
      points: members.reduce((sum, page) => sum + page.points, 0),
      easy: members.filter((page) => page.difficulty === 'easy').length,
      medium: members.filter((page) => page.difficulty === 'medium').length,
      hard: members.filter((page) => page.difficulty === 'hard').length,
      // The ids, in reading order, which is what the listing walks.
      members: spec.pages,
      // Where these pages actually live, so the listing can say so.
      borrowed: [...new Set(members.map((page) => page.group))]
        .filter((group) => group !== spec.group),
    };
  }

  const manifest = {
    totalPages: pages.length,
    totalPoints,
    difficulties,
    weights: POINTS,
    groups,
    blocks,
    collections,
    pages,
  };

  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(outFile, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  console.log(
    `[content-manifest] Generated ${outFile} ` +
      `(${pages.length} pages, ${totalPoints} points)`
  );
  return manifest;
}

generate();
module.exports = generate;
