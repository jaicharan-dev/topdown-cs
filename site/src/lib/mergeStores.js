/**
 * Merges two progress stores.
 *
 * This is the one piece of Phase 2 that can destroy something a user cannot
 * get back, so it is built around two properties rather than around a
 * convenient implementation:
 *
 *   commutative  merge(a, b) equals merge(b, a)
 *   idempotent   merge(merge(a, b), b) equals merge(a, b)
 *
 * Sync runs on every sign in, on every device, in whatever order people
 * happen to open their laptops. Those two properties are what make that
 * safe. Anything resembling "last write wins" on the whole blob would let a
 * phone that has been in a drawer for a month wipe a month of work.
 *
 * A completion used to be impossible to remove by a merge: present on either
 * side meant present in the result. That was chosen to protect a hundred
 * ticks from a stale device, and the cost turned out to be worse than the
 * thing it bought. It did not only stop an unmark travelling between
 * devices, it stopped one working at all, on one device, on its own: the
 * tick went, the next sync merged the server's untouched copy back in, and
 * it returned. The feature was unreachable.
 *
 * Removals are now facts in their own right. Each side carries, beside the
 * completions, the moment each page was last unmarked, and the later of the
 * two wins. A stale device can no longer resurrect anything, because the
 * tombstone it has never seen is newer than the completion it is holding.
 * Both halves merge by taking the later timestamp, which is commutative and
 * idempotent exactly as the union was.
 */

import {
  byNewest,
  HISTORY_LIMIT,
  migrate,
  today,
  __history,
} from './progressStore';

const { capTombstones, rowKey } = __history;

const CURRENT_VERSION = 4;

/**
 * Rebuilds an object with its keys in sorted order.
 *
 * Without this the merge is commutative in content but not in serialisation:
 * `{...a, ...b}` and `{...b, ...a}` hold the same entries in a different
 * insertion order, and JSON.stringify reports them as different. That would
 * make `differs` fire on every sync and upload an identical blob forever.
 */
function canonical(obj) {
  const out = {};
  for (const key of Object.keys(obj).sort()) out[key] = obj[key];
  return out;
}

/** Milliseconds since epoch, or null if the value is not a usable date. */
function timeOf(value) {
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * The later of two timestamps: the most recent time this was done.
 *
 * Completions take this rather than `earliest`, which is a change of
 * meaning and a necessary one. Mark a page, unmark it, mark it again, and
 * the one timestamp that must survive is the third: keeping the first would
 * leave it sitting behind a tombstone written between the two, and the page
 * would resolve as not complete however many times it had been finished.
 */
function latest(a, b) {
  if (!a) return b;
  if (!b) return a;
  const ta = timeOf(a);
  const tb = timeOf(b);
  if (ta === null) return b;
  if (tb === null) return a;
  return ta >= tb ? a : b;
}

export function mergeStores(a, b) {
  const left = migrate(a);
  const right = migrate(b);

  // Completions and their tombstones, each the later of the two sides. Then
  // the pair is resolved, so nothing downstream sees a completion that a
  // newer unmark has already cancelled.
  //
  // migrate() has pruned each side already, so a timestamp arriving here has
  // survived its own side's tombstones. It still has to face the other
  // side's, which is what this second pass is for: the device that unmarked
  // the page and the device that did not are exactly the case.
  const completed = { ...left.completed };
  for (const [id, at] of Object.entries(right.completed)) {
    completed[id] = latest(completed[id], at);
  }

  const cleared = { ...left.cleared };
  for (const [id, at] of Object.entries(right.cleared)) {
    cleared[id] = latest(cleared[id], at);
  }

  for (const [id, at] of Object.entries(cleared)) {
    const doneAt = completed[id];
    if (doneAt && timeOf(at) >= timeOf(doneAt)) delete completed[id];
  }

  // Times completed: whichever side edited the number later, never the sum
  // and never the larger. The sum is not idempotent. The larger cannot go
  // down, which would leave an undone page still claiming to be done twice.
  // Ties go to the larger count, so that two devices holding the same
  // timestamp still agree on an answer.
  const counts = {};
  for (const id of new Set([
    ...Object.keys(left.counts),
    ...Object.keys(right.counts),
  ])) {
    const l = left.counts[id];
    const r = right.counts[id];
    if (!l) counts[id] = r;
    else if (!r) counts[id] = l;
    else {
      const tl = timeOf(l.at) ?? -1;
      const tr = timeOf(r.at) ?? -1;
      if (tl !== tr) counts[id] = tl > tr ? l : r;
      else counts[id] = l.n >= r.n ? l : r;
    }
  }

  // Checkpoints: the same merge, one level deeper, and for the same reason.
  // Each page's ticks are merged key by key rather than one side's object
  // replacing the other's, because two devices holding different halves of
  // a nine thousand word page is exactly the case this has to survive.
  //
  // `latest` and not `earliest`, which is the same correction the
  // completions needed and for the same reason. Keeping the earlier of two
  // tick timestamps can put a tick behind a tombstone that a later tick had
  // already beaten, and the tick then vanishes. Worse, it vanishes only on
  // the first merge: the next one sees the surviving later timestamp again,
  // brings it back, and the two devices trade the same checkpoint back and
  // forth forever. A randomised idempotency check caught it.
  //
  // Canonical ordering goes on the inner objects too. Without it the result
  // holds the same ticks in a different insertion order depending on which
  // store was passed first, and `differs` would upload an identical blob on
  // every sync forever.
  const checkpoints = {};
  for (const side of [left.checkpoints, right.checkpoints]) {
    for (const [page, marks] of Object.entries(side)) {
      const into = checkpoints[page] || (checkpoints[page] = {});
      for (const [id, at] of Object.entries(marks)) {
        into[id] = latest(into[id], at);
      }
    }
  }
  // Checkpoint tombstones, merged and resolved the same way as the pages'.
  const checkpointsCleared = {};
  for (const side of [left.checkpointsCleared, right.checkpointsCleared]) {
    for (const [page, marks] of Object.entries(side)) {
      const into =
        checkpointsCleared[page] || (checkpointsCleared[page] = {});
      for (const [id, at] of Object.entries(marks)) {
        into[id] = latest(into[id], at);
      }
    }
  }
  for (const [page, marks] of Object.entries(checkpointsCleared)) {
    const live = checkpoints[page];
    if (live) {
      for (const [id, at] of Object.entries(marks)) {
        if (live[id] && timeOf(at) >= timeOf(live[id])) delete live[id];
      }
      if (!Object.keys(live).length) delete checkpoints[page];
    }
    checkpointsCleared[page] = canonical(marks);
  }
  for (const [page, marks] of Object.entries(checkpoints)) {
    checkpoints[page] = canonical(marks);
  }

  const activity = {};

  // Seconds: the larger of the two, never the sum. Summing is not idempotent,
  // so syncing twice would double somebody's reading time, and syncing in a
  // loop would inflate it without limit. The cost is that studying on two
  // devices on the same day reports the larger session rather than the total,
  // which undercounts. That is the same direction the tracker already errs in.
  for (const [day, entry] of Object.entries(left.activity)) {
    activity[day] = { completed: 0, seconds: entry.seconds || 0 };
  }
  for (const [day, entry] of Object.entries(right.activity)) {
    const existing = activity[day];
    activity[day] = {
      completed: 0,
      seconds: Math.max(existing ? existing.seconds : 0, entry.seconds || 0),
    };
  }

  // Daily completion counts are DERIVED from the merged timestamps rather
  // than added up from both sides. Adding them would double count every page
  // present on both devices. Deriving them is idempotent by construction, and
  // it quietly repairs any drift in a store that was damaged earlier.
  for (const at of Object.values(completed)) {
    if (timeOf(at) === null) continue;
    const day = today(new Date(at));
    if (!activity[day]) activity[day] = { completed: 0, seconds: 0 };
    activity[day].completed += 1;
  }

  // Drop days that ended up holding nothing, so repeated merges cannot grow
  // the blob with empty entries.
  for (const [day, entry] of Object.entries(activity)) {
    if (!entry.completed && !entry.seconds) delete activity[day];
  }

  // Section time: the larger of the two, for the same reason as the daily
  // seconds. Summing is not idempotent and syncing twice would double it.
  const sections = {};
  for (const [group, seconds] of Object.entries(left.sections)) {
    sections[group] = seconds;
  }
  for (const [group, seconds] of Object.entries(right.sections)) {
    sections[group] = Math.max(sections[group] || 0, seconds);
  }

  // History: the union, keyed on the page and the moment it was completed,
  // so the same completion arriving from both sides stays one row. Newest
  // first and cut to the limit, which is deterministic and therefore still
  // commutative: both devices cut the same union at the same place.
  //
  // Rows a tombstone has overtaken are dropped, so unmarking a page takes
  // its row off every device rather than only the one that did it.
  //
  // Rows a reader has deleted are dropped the same way, and that pass is
  // what makes the deletion travel. A union cannot subtract, so without the
  // tombstones the device that still has the row would hand it back on the
  // next sync and the delete button would be decoration.
  // `latest` per key rather than one side's object over the other's. Only
  // the presence of a key changes what the history holds, but a value that
  // depended on which store was handed over first would make `differs` fire
  // on every sync and upload an identical blob forever.
  const deletions = { ...left.historyCleared };
  for (const [key, at] of Object.entries(right.historyCleared)) {
    deletions[key] = latest(deletions[key], at);
  }
  const historyCleared = capTombstones(deletions);

  const visits = new Map();
  for (const visit of [...left.history, ...right.history]) {
    const clearedAt = cleared[visit.id];
    if (clearedAt && timeOf(clearedAt) >= timeOf(visit.at)) continue;
    const key = rowKey(visit.id, visit.at);
    if (historyCleared[key]) continue;
    visits.set(key, visit);
  }
  const history = [...visits.values()].sort(byNewest).slice(0, HISTORY_LIMIT);

  // Profile: whichever was edited later. Ties go to the larger serialisation
  // rather than to a side, because "whichever I was handed first" would not
  // be commutative and the two devices would disagree forever.
  const profile = pickProfile(left.profile, right.profile);

  return {
    version: CURRENT_VERSION,
    completed: canonical(completed),
    cleared: canonical(cleared),
    counts: canonical(counts),
    activity: canonical(activity),
    sections: canonical(sections),
    checkpoints: canonical(checkpoints),
    checkpointsCleared: canonical(checkpointsCleared),
    history,
    historyCleared: canonical(historyCleared),
    /**
     * The higher mark wins, and null loses to any number.
     *
     * The one merge in here that needs no timestamp, because the value only
     * ever climbs. Taking the larger is also what stops the announcement
     * firing twice: a reader who passed a rank on their phone and then
     * opens their laptop, where the mark is still lower, would otherwise be
     * congratulated a second time for the same rank the moment the two
     * copies met.
     */
    rankSeen: higherRank(a.rankSeen, b.rankSeen),
    profile,
  };
}

function higherRank(a, b) {
  const na = Number.isInteger(a) ? a : null;
  const nb = Number.isInteger(b) ? b : null;
  if (na === null) return nb;
  if (nb === null) return na;
  return Math.max(na, nb);
}

function pickProfile(a, b) {
  const ta = timeOf(a.updatedAt) ?? -1;
  const tb = timeOf(b.updatedAt) ?? -1;
  if (ta !== tb) return ta > tb ? { ...a } : { ...b };
  const sa = JSON.stringify(canonical(a));
  const sb = JSON.stringify(canonical(b));
  return sa >= sb ? { ...a } : { ...b };
}

/**
 * Whether a merge would change what is already stored remotely, so an
 * unchanged session does not write on every page load.
 */
export function differs(a, b) {
  return JSON.stringify(a) !== JSON.stringify(b);
}
