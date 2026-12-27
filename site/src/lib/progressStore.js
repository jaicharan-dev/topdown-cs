/**
 * The progress store: one versioned blob in localStorage.
 *
 * Deliberately framework-free. Phase 2 will sync this object to a backend,
 * and that sync code should not have to care about React. Everything here is
 * a pure function over a plain object except readStore/writeStore.
 *
 * Every accessor is defensive. localStorage throws rather than returning null
 * in a private window, with site data blocked, or inside some embedded
 * browsers, and a study site has no business breaking because of that. On any
 * failure we fall back to an in-memory store: the page still works, the tick
 * just does not survive a reload.
 */

import { MAX_SECONDS_PER_DAY } from './timeTracker';

const STORAGE_KEY = 'topdowncs:progress';
const CURRENT_VERSION = 4;

/**
 * How many completions the history keeps.
 *
 * It has to be capped: this blob is written to localStorage on every flush
 * and uploaded on every sync, and an uncapped log grows without end. A row
 * is now two short fields rather than five, so two hundred of them cost
 * about 9KB where the old visit log cost 25KB for the same count.
 */
import { RANKS } from '@site/src/lib/ranks';

export const HISTORY_LIMIT = 200;

/**
 * How many deleted history rows the store remembers.
 *
 * Capped for the same reason the history itself is, and at the same number:
 * a reader working through the site deletes far fewer rows than they write,
 * so this is the generous half of the pair.
 */
export const HISTORY_TOMBSTONE_LIMIT = HISTORY_LIMIT;

/** A history row's identity: the page, and the exact instant it was done. */
function rowKey(id, at) {
  return `${id}|${at}`;
}

/** The instant back out of a row key. An ISO stamp holds no pipe. */
function stampOf(key) {
  return key.slice(key.lastIndexOf('|') + 1);
}

/**
 * The newest deletions, and no more than that.
 *
 * Pruned by the moment of the completion rather than the moment of the
 * deletion, so what falls off the end is the tombstones for rows old enough
 * to have been cut from the history on every device anyway. Deterministic to
 * the last tie, because the merge runs this too and has to reach the same
 * answer whichever store it was handed first.
 *
 * The honest cost: delete more than two hundred rows and then sign in on a
 * device that has not synced since, and the oldest of those deletions can
 * come back. The alternative is a list that grows without end.
 */
function capTombstones(marks) {
  const keys = Object.keys(marks);
  if (keys.length <= HISTORY_TOMBSTONE_LIMIT) return marks;
  keys.sort((a, b) => {
    const ta = stampOf(a);
    const tb = stampOf(b);
    if (ta !== tb) return ta < tb ? 1 : -1;
    return a < b ? -1 : 1;
  });
  const out = {};
  for (const key of keys.slice(0, HISTORY_TOMBSTONE_LIMIT))
    out[key] = marks[key];
  return out;
}

export const __history = { rowKey, stampOf, capTombstones };

/**
 * The smallest gap that makes one action provably later than another.
 *
 * A completion and the tombstone that cancels it are compared by timestamp,
 * so the two must never carry the same one. Clicking twice inside a single
 * millisecond is rare and entirely possible, and the loser of that tie would
 * be whichever way the comparison happened to be written.
 */
const TICK_MS = 1;

/**
 * Newest first, and never a tie.
 *
 * Sorting on the timestamp alone leaves rows that share one in whatever
 * order they arrived, which for a merge means the order depends on which
 * store was handed over first. Two devices then disagree about a list
 * holding identical rows, `differs` fires, and they upload to each other
 * forever. Completions cluster in the same second more often than visits
 * did, so this went from unlikely to routine.
 */
export function byNewest(a, b) {
  if (a.at !== b.at) return a.at < b.at ? 1 : -1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** The later of two instants, as an ISO string, treating junk as absent. */
function after(a, b) {
  const ta = Date.parse(a);
  const tb = Date.parse(b);
  if (!Number.isFinite(ta)) return Number.isFinite(tb) ? b : '';
  if (!Number.isFinite(tb)) return a;
  return ta >= tb ? a : b;
}

/** `now`, pushed past `floor` if it would not otherwise be strictly later. */
function strictlyAfter(now, floor) {
  const tNow = now.getTime();
  const tFloor = Date.parse(floor);
  if (!Number.isFinite(tFloor) || tNow > tFloor) return now.toISOString();
  return new Date(tFloor + TICK_MS).toISOString();
}

/** Local calendar day, not UTC: a heatmap should match the user's own date. */
export function today(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function emptyStore() {
  return {
    version: CURRENT_VERSION,
    /** contentId -> ISO timestamp it was LAST marked complete */
    completed: {},
    /**
     * contentId -> ISO timestamp it was last UNMARKED.
     *
     * The tombstone half of the pair. Without it a merge could only ever
     * add completions, because a page missing from one side is
     * indistinguishable from a page that side has never seen. That made
     * unticking useless: the tick went, the next sync merged the server's
     * copy back in, and it returned. A removal has to be a recorded fact of
     * its own before it can travel.
     *
     * A page is complete when `completed` is later than `cleared`. Nothing
     * outside this file performs that comparison, because migrate() prunes
     * the loser out of `completed` on the way in, so every reader of
     * `store.completed` is answering the resolved question without knowing
     * the field exists.
     */
    cleared: {},
    /**
     * contentId -> how many times it has been marked complete.
     *
     * People resolve the same problem months later, and a boolean cannot
     * say so.
     *
     * Stored as { n, at } rather than a bare number, because a bare number
     * can only be merged by taking the larger, and taking the larger means
     * a count can go up but never down. Undoing a completion would then
     * leave the page unmarked and still claiming it had been finished. The
     * timestamp makes the later edit win instead, in either direction.
     *
     * Completing the same page on two devices between syncs still records
     * one rather than two: the later write replaces, it does not add.
     * Undercounting is the right direction for a number nobody can audit.
     */
    counts: {},
    /** 'YYYY-MM-DD' -> { completed: n, seconds: n } */
    activity: {},
    /** manifest group key -> seconds read in that section */
    sections: {},
    /**
     * pageId -> { checkpointId: ISO timestamp it was ticked }
     *
     * Long pages are read over several sittings, and one button at the foot
     * of nine thousand words could say nothing about the four that had been
     * read already. A checkpoint is a resting point the author placed, so
     * progress has somewhere to be between "opened" and "finished".
     *
     * The page's own entry in `completed` is still written, by the tick that
     * completes the last checkpoint, so points, ranks and the heatmap carry
     * on reading one field and needed no changes.
     */
    checkpoints: {},
    /**
     * pageId -> { checkpointId: ISO timestamp it was unticked }
     *
     * The same tombstone as `cleared`, for the same reason. A checkpoint is
     * the only control on a long design page, so without this an untick
     * there had exactly the bug an untick on a question page had.
     */
    checkpointsCleared: {},
    /**
     * completions, newest first: { id, at }
     *
     * Completions, not visits. A log of everything opened buried the four
     * pages somebody finished under the forty they glanced at, and the
     * question a history answers is "what have I done", not "where has my
     * cursor been".
     *
     * Two fields, because the rest is the manifest's to say. A row used to
     * carry its own url, title and group, which went stale the moment a
     * page moved and cost three strings per row to store.
     */
    history: [],
    /**
     * 'contentId|ISO' -> the ISO timestamp that row was deleted.
     *
     * The tombstone half of the history, and needed for exactly the reason
     * `cleared` is needed for completions: the history merges as a union of
     * both sides, so a row merely taken out of this copy is handed straight
     * back by the next sync. A deletion has to be a recorded fact before it
     * can travel.
     *
     * Keyed on the page AND the instant, which together are immutable, so a
     * tombstone can never catch a later completion of the same page. There
     * is no undo: this is the one thing in the store a reader asks to lose.
     */
    historyCleared: {},
    /**
     * The highest rank index already announced to the reader, or null for a
     * store that has never recorded one.
     *
     * Null rather than 0, and this is the whole reason the field can be
     * added without a version bump. migrate() builds every store from
     * emptyStore(), so a default of 0 would read, on a blob written before
     * this field existed, as "nothing has been announced" and would
     * congratulate a reader who is already Expert II on their next page
     * load. Null means "not recorded", which the announcement treats as a
     * store to seed quietly rather than a rank to celebrate. A new reader
     * comes out of the same branch at Beginner, so there is no second case
     * to write.
     *
     * An index, not a name or a point total. Names and thresholds are
     * RANKS's to change, and a rename would otherwise re-announce a rank
     * somebody already has.
     */
    rankSeen: null,
    /** what the reader calls themselves, and their picture */
    profile: emptyProfile(),
  };
}

export function emptyProfile() {
  return {
    name: '',
    /** Lowercase handle. Optional, and the only field with a format. */
    username: '',
    bio: '',
    location: '',
    website: '',
    github: '',
    linkedin: '',
    x: '',
    avatar: '',
    /** Assigned once, in the browser, so there is a name before there is one. */
    reader: '',
    updatedAt: '',
  };
}

/** The named links, in the order the profile shows them. */
export const PROFILE_LINKS = [
  { key: 'website', label: 'Website', placeholder: 'https://yoursite.com' },
  { key: 'github', label: 'GitHub', placeholder: 'https://github.com/you' },
  {
    key: 'linkedin',
    label: 'LinkedIn',
    placeholder: 'https://linkedin.com/in/you',
  },
  { key: 'x', label: 'X', placeholder: 'https://x.com/you' },
];

/** 3 to 20 characters, lowercase letters, digits, underscore, hyphen. */
export const USERNAME_PATTERN = /^[a-z0-9_-]{3,20}$/;

/**
 * Why a username is not acceptable, or '' when it is.
 *
 * Empty is acceptable: none of this is required. What is checked here is
 * shape, not availability. Availability needs a table everyone can read and a
 * unique index, which is a server change rather than a client one, so the
 * honest thing is to validate what can be validated here and not pretend.
 */
export function checkUsername(value) {
  const name = String(value || '').trim();
  if (!name) return '';
  if (name.length < 3) return 'At least 3 characters.';
  if (name.length > 20) return 'At most 20 characters.';
  if (!USERNAME_PATTERN.test(name)) {
    return 'Lowercase letters, numbers, underscore and hyphen only.';
  }
  return '';
}

/**
 * A number for somebody who has not signed in.
 *
 * Random rather than a counter, because a counter would need a server and
 * would also tell every reader how many came before them, which is a number
 * a young site should not be volunteering.
 */
export function makeReaderNumber() {
  return String(1000 + Math.floor(Math.random() * 9000));
}

/**
 * Hands out a reader number if there is not one yet.
 *
 * Returns the SAME store when nothing changed, so a caller can write the
 * result unconditionally without causing a render on every load.
 */
export function ensureReaderNumber(store, now = new Date()) {
  if (store?.profile?.reader) return store;
  const next = carry(store);
  next.profile = { ...next.profile, reader: makeReaderNumber() };
  // Deliberately not touching updatedAt: this is not an edit the reader made,
  // and letting it win a merge would overwrite a real profile from elsewhere
  // with an empty one that happens to have a number.
  return next;
}

/** What to call somebody, in the order they would want to be called it. */
export function displayNameFor(profile, user) {
  if (profile?.name) return profile.name;
  if (profile?.username) return profile.username;
  const meta = user?.user_metadata || {};
  if (meta.full_name) return meta.full_name;
  if (meta.name) return meta.name;
  if (user?.email) return user.email;
  return profile?.reader ? `Reader #${profile.reader}` : 'Reader';
}

/**
 * Bring an older or malformed blob up to the current shape. Returns a valid
 * store for any input, including garbage, so callers never have to branch.
 */
export function migrate(raw) {
  if (!raw || typeof raw !== 'object') return emptyStore();

  const store = emptyStore();

  if (raw.completed && typeof raw.completed === 'object') {
    for (const [id, at] of Object.entries(raw.completed)) {
      if (typeof id === 'string' && id) {
        store.completed[id] = typeof at === 'string' ? at : new Date().toISOString();
      }
    }
  }

  if (raw.activity && typeof raw.activity === 'object') {
    for (const [day, entry] of Object.entries(raw.activity)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) continue;
      store.activity[day] = {
        completed: Number(entry?.completed) || 0,
        seconds: Number(entry?.seconds) || 0,
      };
    }
  }

  // Everything below arrived in version 2. A version 1 blob simply has none
  // of it, which is why each of these is built from whatever is there rather
  // than demanded.
  if (raw.sections && typeof raw.sections === 'object') {
    for (const [group, seconds] of Object.entries(raw.sections)) {
      const amount = Number(seconds);
      if (typeof group === 'string' && group && Number.isFinite(amount) && amount > 0) {
        store.sections[group] = Math.floor(amount);
      }
    }
  }

  if (raw.checkpointsCleared && typeof raw.checkpointsCleared === 'object') {
    for (const [pageId, marks] of Object.entries(raw.checkpointsCleared)) {
      if (typeof pageId !== 'string' || !pageId) continue;
      if (!marks || typeof marks !== 'object') continue;
      const kept = {};
      for (const [ckId, at] of Object.entries(marks)) {
        if (typeof ckId !== 'string' || !ckId) continue;
        if (typeof at === 'string' && Number.isFinite(Date.parse(at))) {
          kept[ckId] = at;
        }
      }
      if (Object.keys(kept).length) store.checkpointsCleared[pageId] = kept;
    }
  }

  // Same resolution as pages, one level deeper, and in the same place and
  // for the same reason: nothing outside this file should have to know.
  for (const [pageId, marks] of Object.entries(store.checkpointsCleared)) {
    const live = store.checkpoints[pageId];
    if (!live) continue;
    for (const [ckId, clearedAt] of Object.entries(marks)) {
      const at = live[ckId];
      if (at && Date.parse(clearedAt) >= Date.parse(at)) delete live[ckId];
    }
    if (!Object.keys(live).length) delete store.checkpoints[pageId];
  }

  // Version 4. Tombstones and the completion counter.
  if (raw.cleared && typeof raw.cleared === 'object') {
    for (const [id, at] of Object.entries(raw.cleared)) {
      if (typeof id === 'string' && id && typeof at === 'string') {
        if (Number.isFinite(Date.parse(at))) store.cleared[id] = at;
      }
    }
  }

  if (raw.counts && typeof raw.counts === 'object') {
    for (const [id, entry] of Object.entries(raw.counts)) {
      if (typeof id !== 'string' || !id) continue;
      // A version 4 store written before counts carried a timestamp holds a
      // bare number here. Keep the number and stamp it at the epoch, so any
      // later edit on any device beats it.
      const n = Math.floor(Number(entry && typeof entry === 'object' ? entry.n : entry));
      // Zero is kept, not dropped. A count that has been taken back down to
      // nothing still has to say WHEN, or the other device's old count of
      // one is the only dated opinion in the merge and it wins.
      if (!Number.isFinite(n) || n < 0) continue;
      const at =
        entry && typeof entry === 'object' && typeof entry.at === 'string'
          ? entry.at
          : '';
      store.counts[id] = {
        n,
        at: Number.isFinite(Date.parse(at)) ? at : new Date(0).toISOString(),
      };
    }
  }

  // Resolve the pair HERE, once, rather than at each of the places that ask
  // whether a page is done. Four roadmaps, the homepage and the summary all
  // read store.completed straight, and a tombstone they each had to
  // remember to consult is a tombstone five of them would forget.
  for (const [id, clearedAt] of Object.entries(store.cleared)) {
    const doneAt = store.completed[id];
    if (doneAt && Date.parse(clearedAt) >= Date.parse(doneAt)) {
      delete store.completed[id];
    }
  }

  // History. A store written before version 4 holds a visit log, and those
  // rows cannot be told apart from completions, so they are not carried
  // over. What replaces them is better than what is lost: one row per page
  // actually completed, stamped with the moment it was completed, which the
  // old log never recorded at all.
  // Deletions are read BEFORE the rows, because they decide which rows
  // there are. Resolved here, once, rather than at each reader, which is
  // the same arrangement `cleared` has and for the same reason.
  if (raw.historyCleared && typeof raw.historyCleared === 'object') {
    for (const [key, at] of Object.entries(raw.historyCleared)) {
      if (typeof key !== 'string' || !key.includes('|')) continue;
      if (typeof at !== 'string' || !Number.isFinite(Date.parse(at))) continue;
      if (!Number.isFinite(Date.parse(stampOf(key)))) continue;
      store.historyCleared[key] = at;
    }
    store.historyCleared = capTombstones(store.historyCleared);
  }

  const rows =
    Number(raw.version) >= 4 && Array.isArray(raw.history)
      ? raw.history
      : Object.entries(store.completed).map(([id, at]) => ({ id, at }));

  const seen = new Set();
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const id = typeof row.id === 'string' ? row.id : '';
    const at = typeof row.at === 'string' ? row.at : '';
    if (!id || !at || Number.isNaN(Date.parse(at))) continue;
    const key = rowKey(id, at);
    if (seen.has(key)) continue;
    if (store.historyCleared[key]) continue;
    seen.add(key);
    store.history.push({ id, at });
  }
  store.history.sort(byNewest);
  store.history = store.history.slice(0, HISTORY_LIMIT);

  // Version 3. Same shape of guard as the rest: a store written before
  // checkpoints existed simply has none, and a malformed one contributes
  // whatever parts of it are well formed.
  if (raw.checkpoints && typeof raw.checkpoints === 'object') {
    for (const [pageId, marks] of Object.entries(raw.checkpoints)) {
      if (typeof pageId !== 'string' || !pageId) continue;
      if (!marks || typeof marks !== 'object') continue;
      const kept = {};
      for (const [ckId, at] of Object.entries(marks)) {
        if (typeof ckId !== 'string' || !ckId) continue;
        kept[ckId] = typeof at === 'string' ? at : new Date().toISOString();
      }
      if (Object.keys(kept).length) store.checkpoints[pageId] = kept;
    }
  }

  // Clamped to a real rank: a corrupt large number would otherwise silence
  // every announcement from then on, and there is no way back from it.
  if (Number.isInteger(raw.rankSeen) && raw.rankSeen >= 0) {
    store.rankSeen = Math.min(raw.rankSeen, RANKS.length - 1);
  }

  if (raw.profile && typeof raw.profile === 'object') {
    const text = (value, max) =>
      typeof value === 'string' ? value.slice(0, max) : '';
    store.profile = {
      name: text(raw.profile.name, 40),
      username: text(raw.profile.username, 20).toLowerCase(),
      bio: text(raw.profile.bio, 280),
      location: text(raw.profile.location, 60),
      website: text(raw.profile.website, 200),
      github: text(raw.profile.github, 200),
      linkedin: text(raw.profile.linkedin, 200),
      x: text(raw.profile.x, 200),
      avatar: typeof raw.profile.avatar === 'string' ? raw.profile.avatar : '',
      reader: text(raw.profile.reader, 12),
      updatedAt: text(raw.profile.updatedAt, 40),
    };
  }

  return store;
}

/**
 * Everything except the field being changed, so each mutation can return a
 * new store without listing the parts it does not touch and quietly dropping
 * one the next time a field is added.
 */
function carry(store) {
  const base = migrate(store);
  return {
    version: CURRENT_VERSION,
    completed: { ...base.completed },
    cleared: { ...base.cleared },
    counts: { ...base.counts },
    activity: { ...base.activity },
    sections: { ...base.sections },
    checkpoints: Object.fromEntries(
      Object.entries(base.checkpoints).map(([page, marks]) => [
        page,
        { ...marks },
      ])
    ),
    checkpointsCleared: Object.fromEntries(
      Object.entries(base.checkpointsCleared).map(([page, marks]) => [
        page,
        { ...marks },
      ])
    ),
    history: base.history.slice(),
    historyCleared: { ...base.historyCleared },
    rankSeen: base.rankSeen,
    profile: { ...base.profile },
  };
}

/**
 * Set only when a real write FAILED, never alongside a successful one. If it
 * shadowed working storage, clearing site data in another tab would fire the
 * storage event, we would read an empty localStorage, and the progress the
 * user just cleared would come straight back from memory.
 */
let memoryFallback = null;

export function readStore() {
  if (typeof window === 'undefined') return emptyStore();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return memoryFallback ? migrate(memoryFallback) : emptyStore();
    return migrate(JSON.parse(raw));
  } catch (err) {
    // blocked, full, private mode, or corrupt JSON
    return memoryFallback ? migrate(memoryFallback) : emptyStore();
  }
}

/**
 * Same-tab subscribers. The `storage` event deliberately does not fire in the
 * tab that caused the write, so without this a dashboard left open would sit
 * there showing stale minutes while the tracker flushed behind it.
 */
const listeners = new Set();

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function writeStore(store) {
  if (typeof window === 'undefined') {
    memoryFallback = store;
    return store;
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    memoryFallback = null;
  } catch (err) {
    // quota or blocked: keep going with the in-memory copy
    memoryFallback = store;
  }
  // One broken subscriber must not stop the others, and must never take down
  // the write that triggered it: a crash here would mean clicking "mark as
  // complete" silently failing.
  for (const listener of listeners) {
    try {
      listener(store);
    } catch (err) {
      // a subscriber's problem, not the store's
    }
  }
  return store;
}

export function isComplete(store, contentId) {
  return Boolean(store?.completed?.[contentId]);
}

/**
 * Mark a page done, or undo it. Returns a NEW store; never mutates.
 *
 * Marking it done writes the timestamp, counts the completion, and puts a
 * row at the top of the history. Undoing it writes a tombstone instead of
 * simply deleting the timestamp, because a deletion is invisible to a merge
 * and a tombstone is not, and takes back the row and the count so that an
 * undo is a real undo rather than a half of one.
 *
 * Each write is forced strictly past the other side's timestamp, so the
 * newer action wins even when both land in the same millisecond.
 */
export function setComplete(store, contentId, complete, now = new Date()) {
  if (!contentId) return store;

  const next = carry(store);
  const day = today(now);
  const wasComplete = Boolean(next.completed[contentId]);

  if (complete && !wasComplete) {
    const at = strictlyAfter(now, next.cleared[contentId]);
    next.completed[contentId] = at;
    // The tombstone is kept rather than deleted. It is older than the
    // completion that just beat it, so it changes nothing here, and a device
    // that has not synced since the unmark needs to see that the unmark
    // happened at all for its own copy to resolve the same way.
    next.counts[contentId] = { n: completionCount(next, contentId) + 1, at };
    next.history = [
      { id: contentId, at },
      ...next.history.filter((row) => !(row.id === contentId && row.at === at)),
    ].slice(0, HISTORY_LIMIT);

    const entry = next.activity[day] || { completed: 0, seconds: 0 };
    next.activity[day] = { ...entry, completed: entry.completed + 1 };
  } else if (!complete && wasComplete) {
    const doneAt = next.completed[contentId];
    next.cleared[contentId] = strictlyAfter(now, doneAt);
    delete next.completed[contentId];

    next.counts[contentId] = {
      n: Math.max(0, completionCount(next, contentId) - 1),
      at: next.cleared[contentId],
    };

    // Take back the row this completion put there, and only that one. An
    // earlier completion of the same page is a thing that genuinely
    // happened and is not this click's to erase.
    let dropped = false;
    next.history = next.history.filter((row) => {
      if (dropped || row.id !== contentId) return true;
      dropped = true;
      return false;
    });

    const entry = next.activity[day];
    if (entry && entry.completed > 0) {
      // only undo today's own tally; yesterday's history is not rewritten
      next.activity[day] = { ...entry, completed: entry.completed - 1 };
    }
  }

  return next;
}

/** How many times this page has been marked complete. */
export function completionCount(store, contentId) {
  const entry = store?.counts?.[contentId];
  const n = Math.floor(Number(entry && typeof entry === 'object' ? entry.n : entry));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/**
 * How many times, in words. Empty for a page never finished.
 *
 * Lives beside the count rather than in each component, because four
 * places say this and four copies of "once, twice, N times" is four
 * chances for them to word it differently.
 */
export function timesLabel(n) {
  const count = Math.max(0, Math.floor(Number(n) || 0));
  if (!count) return '';
  if (count === 1) return 'once';
  if (count === 2) return 'twice';
  return `${count} times`;
}

/**
 * Record finishing a page that is already marked finished.
 *
 * Without this there is no way to say you have done something twice. The
 * button toggles, so a second completion would have to be an unmark
 * followed by a mark, which nets to one and tells the reader a revision
 * never happened.
 *
 * setComplete deliberately stays idempotent, since several callers reach it
 * from checkpoint ticks and a setter that counted every call would inflate
 * on contact.
 */
export function markAgain(store, contentId, now = new Date()) {
  if (!contentId || !isComplete(store, contentId)) {
    return setComplete(store, contentId, true, now);
  }

  const next = carry(store);
  const at = strictlyAfter(now, next.completed[contentId]);

  next.completed[contentId] = at;
  next.counts[contentId] = { n: completionCount(next, contentId) + 1, at };
  next.history = [{ id: contentId, at }, ...next.history].slice(0, HISTORY_LIMIT);

  const day = today(now);
  const entry = next.activity[day] || { completed: 0, seconds: 0 };
  next.activity[day] = { ...entry, completed: entry.completed + 1 };

  return next;
}

/**
 * Erase one page's completions on one calendar day. There is no undo.
 *
 * It takes a day rather than a single instant because that is the unit the
 * reader is looking at: the history collapses a page solved three times in
 * an afternoon into one row, and a delete button that removed the row they
 * can see while leaving two they cannot would not be the button it appears
 * to be.
 *
 * The removal is recorded, not merely performed. Without the tombstone the
 * next sync hands every row straight back, which is the exact bug unticking
 * a page had before `cleared` existed.
 *
 * It costs progress, deliberately and visibly: the count comes down by
 * however many rows went, the day's tally with it, and a page with nothing
 * left on record is unticked, because in this store the tick and the log are
 * one fact seen twice. Returns the SAME store when there is nothing to
 * delete, so a stray call does not re-render every subscriber.
 */
export function deleteCompletions(store, contentId, day, now = new Date()) {
  if (!contentId || !day) return store;

  const base = migrate(store);
  const doomed = base.history.filter(
    (row) => row.id === contentId && today(new Date(row.at)) === day
  );
  if (!doomed.length) return store;

  const next = carry(base);
  const gone = new Set(doomed.map((row) => rowKey(row.id, row.at)));

  // Strictly later than every timestamp this edit touches, so it wins the
  // merge against a device still holding the rows it is removing.
  let floor = after(next.counts[contentId]?.at, next.cleared[contentId]);
  floor = after(floor, next.completed[contentId]);
  for (const row of doomed) floor = after(floor, row.at);
  const at = strictlyAfter(now, floor);

  next.history = next.history.filter(
    (row) => !gone.has(rowKey(row.id, row.at))
  );
  for (const key of gone) next.historyCleared[key] = at;
  next.historyCleared = capTombstones(next.historyCleared);

  const left = Math.max(0, completionCount(next, contentId) - doomed.length);
  next.counts[contentId] = { n: left, at };

  const liveRow = gone.has(rowKey(contentId, next.completed[contentId]));
  if (liveRow || left === 0) {
    // The tick was standing on one of the rows that just went. It falls back
    // to the newest completion still on record, which keeps a page finished
    // in March and deleted in June finished, and is unticked only when there
    // is genuinely nothing left to stand on.
    const fallback =
      left > 0 && liveRow
        ? next.history.find((row) => row.id === contentId)
        : null;
    if (
      fallback &&
      after(fallback.at, next.cleared[contentId]) === fallback.at
    ) {
      next.completed[contentId] = fallback.at;
    } else {
      next.cleared[contentId] = at;
      delete next.completed[contentId];
    }
  }

  // That day's tally, which is what the heatmap and the active-day count
  // read. Only that day: nothing else the reader did has moved.
  const entry = next.activity[day];
  if (entry) {
    const remaining = Math.max(0, entry.completed - doomed.length);
    if (!remaining && !entry.seconds) delete next.activity[day];
    else next.activity[day] = { ...entry, completed: remaining };
  }

  return next;
}

/**
 * Adds recorded reading time to today's tally.
 *
 * Returns the SAME object when there is nothing to add, so a flush of zero
 * seconds does not re-render every subscriber. The daily cap is enforced here
 * rather than in the tracker because this is the only place that knows what
 * the day already holds.
 */
export function addSeconds(store, seconds, now = new Date(), group = '') {
  const amount = Math.max(0, Math.floor(Number(seconds) || 0));
  if (!amount) return store;

  const day = today(now);
  const entry = store?.activity?.[day] || { completed: 0, seconds: 0 };
  const capped = Math.min(MAX_SECONDS_PER_DAY, (entry.seconds || 0) + amount);
  if (capped === entry.seconds) return store;

  const next = carry(store);
  next.activity[day] = { ...entry, seconds: capped };

  // The section gets only what the day actually accepted, so a day that hits
  // the cap cannot hand a section more time than the day itself recorded.
  if (group) {
    const added = capped - (entry.seconds || 0);
    next.sections[group] = (next.sections[group] || 0) + added;
  }

  return next;
}

/** Name and picture. An empty patch value clears that field. */
export function setProfile(store, patch, now = new Date()) {
  const next = carry(store);
  const take = (key, max, transform) => {
    if (patch[key] === undefined) return next.profile[key];
    const value = String(patch[key]).slice(0, max);
    return transform ? transform(value) : value;
  };
  next.profile = {
    name: take('name', 40),
    username: take('username', 20, (v) => v.trim().toLowerCase()),
    bio: take('bio', 280),
    location: take('location', 60),
    website: take('website', 200),
    github: take('github', 200),
    linkedin: take('linkedin', 200),
    x: take('x', 200),
    avatar: patch.avatar === undefined ? next.profile.avatar : patch.avatar || '',
    reader: take('reader', 12),
    updatedAt: now.toISOString(),
  };
  return next;
}

/**
 * Completed pages split by difficulty, for the ring on the homepage.
 *
 * Counted from the pages themselves rather than from a stored tally: a tally
 * would be a second source of truth for something already recorded, and the
 * two would drift the first time a page changed difficulty.
 */
export function difficultyBreakdown(store, manifest) {
  const done = store?.completed || {};
  const out = {};
  for (const [key, total] of Object.entries(manifest.difficulties || {})) {
    out[key] = { done: 0, total };
  }
  for (const page of manifest.pages) {
    if (!done[page.id]) continue;
    const bucket = out[page.difficulty];
    if (bucket) bucket.done += 1;
  }
  return out;
}

/** Seconds read across a set of manifest groups. */
export function sectionSeconds(store, groups = []) {
  const sections = store?.sections || {};
  let total = 0;
  for (const group of groups) total += Number(sections[group]) || 0;
  return total;
}

export function toggleComplete(store, contentId, now = new Date()) {
  return setComplete(store, contentId, !isComplete(store, contentId), now);
}

/* ------------------------------------------------------------------ *
 * Checkpoints
 *
 * A checkpoint belongs to a page and is identified by a short slug the
 * author writes into the page. The pair (pageId, checkpointId) is the key,
 * so two pages may use the same slug without colliding and a checkpoint
 * cannot outlive the page that declared it.
 * ------------------------------------------------------------------ */

/** The ticks on one page, as a plain object. Never null. */
export function checkpointsFor(store, contentId) {
  const marks = store?.checkpoints?.[contentId];
  return marks && typeof marks === 'object' ? marks : {};
}

export function isCheckpointDone(store, contentId, checkpointId) {
  return Boolean(checkpointsFor(store, contentId)[checkpointId]);
}

/** How many of this page's checkpoints are ticked. */
export function checkpointCount(store, contentId) {
  return Object.keys(checkpointsFor(store, contentId)).length;
}

/**
 * Tick or untick one checkpoint, and keep the page's own completion in step.
 *
 * `total` is how many checkpoints the page declares, which comes from the
 * manifest: the store has no way to know, and without it the last tick could
 * not tell that it was the last. Passing 0 leaves completion alone, which is
 * what a caller that does not know should do rather than guess.
 *
 * Completing the last one marks the page complete, and unticking any one
 * marks it incomplete again, so the two can never disagree in this browser.
 * They can disagree after a merge, where two devices hold different halves
 * of the same page; summarise() closes that gap when it counts.
 */
export function setCheckpoint(
  store,
  contentId,
  checkpointId,
  done,
  { total = 0, now = new Date() } = {}
) {
  if (!contentId || !checkpointId) return store;

  const next = carry(store);
  const marks = { ...checkpointsFor(next, contentId) };
  const tombs = { ...(next.checkpointsCleared[contentId] || {}) };

  if (done) {
    marks[checkpointId] = strictlyAfter(now, tombs[checkpointId]);
  } else {
    tombs[checkpointId] = strictlyAfter(now, marks[checkpointId]);
    delete marks[checkpointId];
  }

  if (Object.keys(marks).length) next.checkpoints[contentId] = marks;
  else delete next.checkpoints[contentId];

  if (Object.keys(tombs).length) next.checkpointsCleared[contentId] = tombs;
  else delete next.checkpointsCleared[contentId];

  if (!total) return next;

  // setComplete carries the store again, which is one more copy than this
  // strictly needs. It is also the only place that knows how to keep the
  // day's completion tally straight, and duplicating that here is how the
  // two would drift.
  const all = Object.keys(marks).length >= total;
  if (all !== Boolean(next.completed[contentId])) {
    return setComplete(next, contentId, all, now);
  }
  return next;
}

export function toggleCheckpoint(store, contentId, checkpointId, options = {}) {
  return setCheckpoint(
    store,
    contentId,
    checkpointId,
    !isCheckpointDone(store, contentId, checkpointId),
    options
  );
}

/**
 * Completion counts for the whole site and per group, weighted by difficulty.
 * `manifest` is src/data/contentManifest.json.
 */
export function summarise(store, manifest) {
  const done = store?.completed || {};
  const marks = store?.checkpoints || {};
  const groups = {};

  for (const [key, group] of Object.entries(manifest.groups)) {
    groups[key] = {
      label: group.label,
      pages: group.pages,
      points: group.points,
      completedPages: 0,
      completedPoints: 0,
    };
  }

  let completedPages = 0;
  let completedPoints = 0;

  for (const page of manifest.pages) {
    const total = page.checkpoints ? page.checkpoints.length : 0;

    // A checkpointed page scores as it is read rather than all at once. A
    // nine thousand word design worked through to its third break has four
    // fifths of the reading behind it, and a page count that says 0 is the
    // reason the ranks were wrong about this section in the first place.
    const ticked = total
      ? Math.min(total, Object.keys(marks[page.id] || {}).length)
      : 0;

    // Complete if the page says so, or if every checkpoint is ticked. The
    // second case is the one that cannot happen in a single browser, where
    // the last tick writes the completion itself; it happens after a merge,
    // where two devices held different halves of the same page.
    const finished = Boolean(done[page.id]) || (total > 0 && ticked >= total);

    // A ticked checkpoint is worth its page's difficulty weight, matching
    // how the manifest totals them: a page's points are its checkpoint
    // count times that weight. Scoring a tick as 1 here while the manifest
    // weighted it would put the ceiling out of reach, so the weight is read
    // from the manifest rather than written down twice.
    const weight = manifest.weights?.[page.difficulty] || 1;
    const points = total ? ticked * weight : finished ? page.points : 0;

    if (!finished && !points) continue;

    if (finished) completedPages += 1;
    completedPoints += finished && !total ? page.points : points;

    const g = groups[page.group];
    if (g) {
      if (finished) g.completedPages += 1;
      g.completedPoints += finished && !total ? page.points : points;
    }
  }

  return {
    completedPages,
    totalPages: manifest.totalPages,
    completedPoints,
    totalPoints: manifest.totalPoints,
    percent: manifest.totalPages
      ? Math.round((completedPages / manifest.totalPages) * 100)
      : 0,
    groups,
  };
}

/** 'YYYY-MM-DD' -> a Date in LOCAL time. Parsing it as ISO would shift the
 * day backwards for anybody west of UTC, which would put yesterday evening's
 * reading in the wrong square of the heatmap. */
export function fromDay(day) {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** Days that saw at least one page completed, most recent first. */
function activeDayKeys(store) {
  return Object.entries(store?.activity || {})
    .filter(([, entry]) => (entry?.completed || 0) > 0 || (entry?.seconds || 0) > 0)
    .map(([day]) => day)
    .sort()
    .reverse();
}

/**
 * Active days and recorded time.
 *
 * Streaks used to live here and have been taken out on purpose. A streak
 * turns a missed day into a loss, and somebody who skips a weekend should
 * come back to a site that is glad to see them rather than one holding up
 * what they broke.
 */
export function activityStats(store) {
  const days = activeDayKeys(store);
  const totalSeconds = Object.values(store?.activity || {}).reduce(
    (sum, entry) => sum + (Number(entry?.seconds) || 0),
    0
  );

  return {
    activeDays: days.length,
    totalSeconds,
    firstDay: days.length ? days[days.length - 1] : null,
    lastDay: days.length ? days[0] : null,
  };
}

/**
 * Seconds read on one day.
 *
 * Takes the day rather than asking the clock, for the same reason the
 * heatmap does: this site is prerendered, and anything that reads the date
 * while rendering stamps the build's date into the markup and the browser's
 * into the first client render, which is two different trees as far as
 * React is concerned. The caller passes the day once it is in a browser.
 */
export function secondsOn(store, day) {
  if (!day) return 0;
  return Number(store?.activity?.[day]?.seconds) || 0;
}

/**
 * Records that a rank has been announced. Never lowers the mark: a rank
 * that has been celebrated stays celebrated, including after an untick
 * drops the reader back below its threshold, because the alternative is
 * congratulating them a second time for reaching it again.
 */
export function setRankSeen(store, index) {
  const next = Number(index);
  if (!Number.isInteger(next) || next < 0) return store;
  const now = Math.min(next, RANKS.length - 1);
  if (store.rankSeen !== null && store.rankSeen >= now) return store;
  return { ...store, rankSeen: now };
}

export const __internal = { STORAGE_KEY, CURRENT_VERSION };
