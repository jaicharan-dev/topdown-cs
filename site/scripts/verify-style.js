/**
 * Checks content against STYLE.md.
 *
 * A written style guide is a mood. This is the part of it a script can
 * hold you to, which is the mechanical part: the sections a page must
 * have, the phrases we overuse, the punctuation we do not use.
 *
 * Two severities, because the site is mid-conversion. A page that has been
 * converted to the full template must pass everything, and a failure there
 * is an error. A page that has not been converted yet gets the same
 * findings as warnings, so the check is useful from the first day rather
 * than after all 169 have been rewritten.
 *
 * A page counts as converted once it carries any of the three sections
 * added in the 125 rewrite. Derived rather than listed in a ledger, so
 * there is no second file to forget to update, and a half converted page
 * is caught instead of quietly skipped.
 */

const fs = require('fs');
const path = require('path');

const docsDir = path.resolve(__dirname, '../docs');
const DSA_DIR = path.join(docsDir, 'dsa');

/** On every DSA question page, in this order. */
const CORE_SECTIONS = [
  'Picture it',
  'How to think about it',
  'Walking through the example',
  'The code',
  'Time and space complexity',
  'Remember this',
];

/** Added by the 125 rewrite. All three, or none. */
const CONVERTED_SECTIONS = ['Examples', 'Constraints', 'Common mistakes'];

/** What fits in the content column before a code fence starts scrolling. */
const EXAMPLE_WIDTH = 56;

/**
 * Counted across the corpus before being written down, so this is what we
 * actually overuse rather than a guess at what bad writing looks like.
 */
const BANNED = [
  ['on the fly', 'as we go'],
  ['up front', 'first, or before we start'],
  ['under the hood', 'inside, or what actually happens'],
  ['for free', 'without any extra work'],
  ['buys you', 'what you get for it is'],
  ['earns its', 'is worth the cost because'],
  ['pays for itself', 'is worth the cost because'],
  ['falls out of', 'is a direct result of'],
  ['at a stroke', 'in one step'],
  ['does the same job', 'gets the same answer'],
  ['do the same job', 'get the same answer'],
  ['the whole reason', 'why we do this is'],
  ['is the whole point', 'is why we do this'],
  ['the trick is', 'the key idea is'],
  ['the catch', 'the cost, or the problem with this'],
];

function walk(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (entry.name.endsWith('.md')) out.push(full);
  }
  return out;
}

/** Line numbers are what make a finding actionable rather than a scolding. */
function linesOf(text) {
  return text.split(/\r?\n/);
}

/** Headings, in the order they appear, so order can be checked too. */
function headings(lines) {
  return lines
    .map((line, i) => ({ line: i + 1, m: /^###\s+(.+?)\s*$/.exec(line) }))
    .filter((x) => x.m)
    .map((x) => ({ line: x.line, text: x.m[1] }));
}

/**
 * Code fences, so prose rules are not applied to code. "up front" inside a
 * comment is still prose, but a variable named `catch` is not a style
 * problem and flagging it would teach people to ignore the checker.
 */
function fenceRanges(lines) {
  const ranges = [];
  let open = null;
  lines.forEach((line, i) => {
    if (/^\s*```/.test(line)) {
      if (open === null) open = i;
      else {
        ranges.push([open, i]);
        open = null;
      }
    }
  });
  if (open !== null) ranges.push([open, lines.length]);
  return ranges;
}

const inAnyRange = (i, ranges) =>
  ranges.some(([a, b]) => i >= a && i <= b);

function checkFile(file) {
  const rel = path.relative(docsDir, file).replace(/\\/g, '/');
  const text = fs.readFileSync(file, 'utf8');
  const lines = linesOf(text);
  const fences = fenceRanges(lines);
  const heads = headings(lines);
  const names = heads.map((h) => h.text);
  const isDsa = file.startsWith(DSA_DIR);

  const converted = CONVERTED_SECTIONS.some((s) => names.includes(s));
  const findings = [];
  const add = (line, rule, message) => findings.push({ line, rule, message });

  // Em dashes. Never, anywhere, converted or not.
  lines.forEach((line, i) => {
    if (line.includes('\u2014')) {
      add(i + 1, 'em-dash', 'em dash: use a comma, a full stop or a colon');
    }
  });

  // Overused phrases, in prose only.
  lines.forEach((line, i) => {
    if (inAnyRange(i, fences)) return;
    const lower = line.toLowerCase();
    for (const [phrase, better] of BANNED) {
      if (lower.includes(phrase)) {
        add(i + 1, 'phrase', `"${phrase}": try ${better}`);
      }
    }
  });

  if (isDsa) {
    for (const section of CORE_SECTIONS) {
      if (!names.includes(section)) {
        add(0, 'section', `missing required section: ### ${section}`);
      }
    }

    // All three or none, so a half converted page cannot hide.
    if (converted) {
      for (const section of CONVERTED_SECTIONS) {
        if (!names.includes(section)) {
          add(0, 'section', `converted page is missing: ### ${section}`);
        }
      }

      // Example blocks do not scroll sideways.
      //
      // A code fence does not wrap, so a line past the content column just
      // disappears behind a scrollbar. 58 characters is what fits at the
      // desktop width; 56 leaves a little room. Found by measuring the
      // rendered page rather than by guessing, after a hanging indent put
      // every example on 72 characters and pushed them all off the edge.
      //
      // Every example block carries its own explanation.
      const examples = heads.find((h) => h.text === 'Examples');
      if (examples) {
        const next = heads.find((h) => h.line > examples.line);
        const end = next ? next.line - 1 : lines.length;
        const slice = lines.slice(examples.line, end);
        const blocks = fenceRanges(slice);
        for (const [a, b] of blocks) {
          const body = slice.slice(a, b + 1).join('\n');
          if (!/Explanation:/.test(body)) {
            add(
              examples.line + a + 1,
              'example',
              'example block has no Explanation: inside it'
            );
          }
          slice.slice(a + 1, b).forEach((line, j) => {
            if (line.length > EXAMPLE_WIDTH) {
              add(
                examples.line + a + j + 2,
                'example',
                `example line is ${line.length} characters; over ` +
                  `${EXAMPLE_WIDTH} scrolls sideways on the page`
              );
            }
          });
        }
      }
    }
  }

  return { rel, converted, isDsa, findings };
}

const files = walk(docsDir).sort();
const results = files.map(checkFile);

let errors = 0;
let warnings = 0;

for (const r of results) {
  if (!r.findings.length) continue;
  const fatal = r.converted || r.findings.some((f) => f.rule === 'em-dash');
  const label = fatal ? 'error' : 'warn';
  console.log(`\n${r.rel}${r.converted ? '' : '  (not yet converted)'}`);
  for (const f of r.findings) {
    const where = f.line ? `:${f.line}` : '';
    console.log(`  ${label}${where}  [${f.rule}] ${f.message}`);
    if (fatal) errors += 1;
    else warnings += 1;
  }
}

const dsa = results.filter((r) => r.isDsa);
const done = dsa.filter((r) => r.converted).length;

console.log(
  `\n[style] ${results.length} pages. ${done} of ${dsa.length} DSA pages ` +
    `converted to the full template.`
);
console.log(`[style] ${errors} error${errors === 1 ? '' : 's'}, ${warnings} warning${warnings === 1 ? '' : 's'}.`);

if (errors) {
  console.log('[style] See STYLE.md.');
  process.exit(1);
}
