/**
 * Checks that every field of the progress store survives a round trip.
 *
 * The store is rebuilt from an explicit list of fields in three places:
 * emptyStore(), which defines the shape; carry(), which every mutator uses
 * to copy a store before changing it; and mergeStores(), which combines two
 * devices. A field added to the first and forgotten in either of the others
 * is silently dropped on the next write, and nothing fails: the value is
 * simply gone the next time anything reads it.
 *
 * That is not hypothetical. `rankSeen` was added, carry() was not updated,
 * and the result was a rank announcement that could never fire, because the
 * mark recording which ranks had been announced was erased by the very tick
 * that earned the next one.
 *
 * Read from the source text rather than by importing the modules, which use
 * webpack's @site alias and do not resolve under plain node.
 */

const fs = require('fs');
const path = require('path');

const STORE = path.join(__dirname, '..', 'src', 'lib', 'progressStore.js');
const MERGE = path.join(__dirname, '..', 'src', 'lib', 'mergeStores.js');

/** Block and line comments out, so only code is counted. */
function strip(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
}

/**
 * The keys of the object literal a function returns.
 *
 * Brace counting from the `return {` rather than a regex over the whole
 * body: these literals nest several levels deep, and only the keys at the
 * top level are store fields.
 */
function returnedKeys(source, marker) {
  const start = source.indexOf(marker);
  if (start === -1) return null;

  const open = source.indexOf('return {', start);
  if (open === -1) return null;

  let depth = 0;
  let end = -1;
  for (let i = open + 'return '.length; i < source.length; i += 1) {
    const ch = source[i];
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        end = i;
        break;
      }
    }
  }
  if (end === -1) return null;

  // Comments go before anything is counted. These literals are heavily
  // commented and the prose contains both braces and commas: a note reading
  // "stored as { n, at } rather than a bare number" would otherwise open a
  // nesting level that never closes and swallow every field after it.
  const body = strip(source.slice(open + 'return {'.length, end));
  const keys = [];
  let depth2 = 0;
  let line = '';
  for (const ch of body) {
    if (ch === '{' || ch === '[' || ch === '(') depth2 += 1;
    if (ch === '}' || ch === ']' || ch === ')') depth2 -= 1;
    if (ch === ',' && depth2 === 0) {
      keys.push(line);
      line = '';
    } else {
      line += ch;
    }
  }
  keys.push(line);

  return keys
    .map((entry) => entry.trim())
    .map((entry) => {
      // Shorthand counts: mergeStores builds `history` and `profile` above
      // the literal and names them alone, which is the same field.
      const match = entry.match(/^([A-Za-z_$][\w$]*)\s*(?::|$)/);
      return match ? match[1] : null;
    })
    .filter(Boolean);
}

const storeSource = fs.readFileSync(STORE, 'utf8');
const mergeSource = fs.readFileSync(MERGE, 'utf8');

const shape = returnedKeys(storeSource, 'export function emptyStore');
const carried = returnedKeys(storeSource, 'function carry(store)');
const merged = returnedKeys(mergeSource, 'export function mergeStores');

const problems = [];

if (!shape || !shape.length) problems.push('could not read the fields of emptyStore()');
if (!carried || !carried.length) problems.push('could not read the fields of carry()');
if (!merged || !merged.length) problems.push('could not read the fields of mergeStores()');

if (shape && carried) {
  for (const key of shape) {
    if (!carried.includes(key)) {
      problems.push(
        `carry() drops "${key}". Every mutator copies a store through it, so ` +
          'the field would be erased by the next tick.'
      );
    }
  }
}

if (shape && merged) {
  for (const key of shape) {
    if (!merged.includes(key)) {
      problems.push(
        `mergeStores() drops "${key}". The field would survive on one device ` +
          'and vanish the moment it met another.'
      );
    }
  }
}

if (problems.length) {
  console.error('Progress store shape:');
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}

console.log(
  `OK: all ${shape.length} progress store fields survive carry() and mergeStores().`
);
