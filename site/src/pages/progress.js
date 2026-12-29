/**
 * The progress dashboard, and the profile.
 *
 * Everything shown here comes from localStorage, so the prerendered version
 * of this page is necessarily empty and fills in once the store has loaded.
 *
 * Four sections, each reachable by `?at=` from the navbar: who you are, where
 * you stand, what you have been doing, and what you have read. A query
 * parameter rather than an anchor, because Docusaurus checks anchors against
 * the headings it collected from MDX and warns about every id a React page
 * writes for itself, however real that id is.
 *
 * There is no "by subject" breakdown any more. The roadmap on the homepage
 * already shows every subject with its counts, drawn in the shape of the
 * thing, and a second list of the same numbers was the weaker of the two.
 */

import Layout from '@theme/Layout';
import Link from '@docusaurus/Link';
import { useLocation } from '@docusaurus/router';
import { useWindowSize } from '@docusaurus/theme-common';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import DifficultyRing from '@site/src/components/DifficultyRing';
import GoogleMark from '@site/src/components/GoogleMark';
import SignInPrompt from '@site/src/components/SignInPrompt';
import RankLadder from '@site/src/components/RankLadder';
import RankRail from '@site/src/components/RankRail';
import YearHeatmap from '@site/src/components/YearHeatmap';
import manifest from '@site/src/data/contentManifest.json';
import useProgress from '@site/src/hooks/useProgress';
import useCloudSync from '@site/src/hooks/useCloudSync';
import useSession from '@site/src/hooks/useSession';
import { ACCEPTED_TYPES, fileToAvatar, initialsFor } from '@site/src/lib/avatar';
import { describeNextLevel, levelFromSeconds } from '@site/src/lib/levels';
import {
  activityStats,
  checkUsername,
  difficultyBreakdown,
  displayNameFor,
  PROFILE_LINKS,
  summarise,
  timesLabel,
  today,
} from '@site/src/lib/progressStore';
import { formatDuration } from '@site/src/lib/timeTracker';
import styles from './progress.module.css';

const SECTIONS = ['profile', 'standing', 'activity', 'history'];

/** "Today", "Yesterday", or a written date, for a history heading. */
function dayHeading(day, now) {
  if (day === today(now)) return 'Today';
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (day === today(yesterday)) return 'Yesterday';
  const [y, m, d] = day.split('-').map(Number);
  /* Short forms. The heading is uppercased in CSS, and "SUNDAY 20 DECEMBER"
     set in caps at 0.12em of tracking is a banner across the list rather
     than a label on it. "SUN 20 DEC" is the same information at a third
     of the width. */
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

/* What a history row is coloured by. Difficulty, because that is the one
   fact about a finished page worth seeing at a glance down a column: a day
   of three hard pages and a day of three easy ones are not the same day,
   and nothing in the list said so. */
const BAND = {
  easy: { tint: 'var(--csf-easy)', word: 'Easy' },
  medium: { tint: 'var(--csf-medium)', word: 'Med.' },
  hard: { tint: 'var(--csf-hard)', word: 'Hard' },
};

/**
 * A question that has to be answered before anything happens.
 *
 * Not window.confirm, which cannot say more than a line and cannot say it in
 * the site's own voice, and which a reader has learned to dismiss without
 * reading. Escape and the backdrop both cancel and the cancel button takes
 * focus on open, so the safe answer is the easiest one to give and the
 * destructive one is never a stray keypress away.
 */
function Confirm({
  title,
  confirmLabel,
  danger,
  onConfirm,
  onCancel,
  children,
}) {
  const cancelRef = useRef(null);
  const boxRef = useRef(null);

  useEffect(() => {
    cancelRef.current?.focus();
    const onKey = (event) => {
      if (event.key === 'Escape') {
        onCancel();
        return;
      }
      // Tab stays inside. Two buttons is a small trap to build and a real
      // one to need: a reader on the keyboard who tabs out of this lands on
      // the delete buttons underneath it, which is the one place they
      // should not be while a question about deleting is still open.
      if (event.key !== 'Tab' || !boxRef.current) return;
      const stops = boxRef.current.querySelectorAll('button');
      if (!stops.length) return;
      const first = stops[0];
      const last = stops[stops.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  return (
    <div className={styles.scrim} onClick={onCancel}>
      <div
        ref={boxRef}
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(event) => event.stopPropagation()}>
        <h3 className={styles.dialogTitle}>{title}</h3>
        <div className={styles.dialogBody}>{children}</div>
        <div className={styles.dialogActions}>
          <button
            type="button"
            ref={cancelRef}
            className={styles.dialogCancel}
            onClick={onCancel}>
            Cancel
          </button>
          {/* Red is reserved for the click that actually destroys
              something. A warning that only turns a mode on is not that
              click, and dressing it in the same colour would teach the
              reader to read past the colour. */}
          <button
            type="button"
            className={danger ? styles.dialogDanger : styles.dialogConfirm}
            onClick={onConfirm}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Every page the manifest knows, by id, for resolving a history row. */
const PAGES_BY_ID = new Map(manifest.pages.map((page) => [page.id, page]));

/**
 * What you have finished, newest first.
 *
 * A row is stored as nothing but a page id and a moment. Its title, link
 * and subject are read from the manifest here rather than copied into the
 * store when it was written, because a row written last March would still
 * be carrying March's title and March's url today. A row whose page no
 * longer exists is skipped: there is nowhere for it to lead.
 */
function History({ visits, groups, counts, editing, onDelete }) {
  const now = new Date();

  /*
   * One row per problem per day, holding the last time it was finished
   * that day.
   *
   * Solving the same question four times in an afternoon is four rows of
   * the same title, which is a log rather than a history: it says nothing
   * the count chip does not already say, and it buries whatever else was
   * done that day under one repeated line. Across days the repeat is the
   * interesting part, so that is left alone.
   *
   * The later time wins rather than the first seen, so this does not
   * depend on the store handing its rows over newest-first.
   */
  const days = useMemo(() => {
    const out = [];
    const byDay = new Map();
    for (const visit of visits) {
      const page = PAGES_BY_ID.get(visit.id);
      if (!page) continue;
      const day = today(new Date(visit.at));
      let rows = byDay.get(day);
      if (!rows) {
        rows = new Map();
        byDay.set(day, rows);
        out.push({ day, rows });
      }
      // `n` is how many store rows this one line stands for, which the
      // delete confirmation needs: a reader is entitled to know that the
      // row they are erasing is three completions and not one.
      const kept = rows.get(visit.id);
      if (!kept) rows.set(visit.id, { ...visit, page, n: 1 });
      else {
        rows.set(visit.id, {
          ...kept,
          at: visit.at > kept.at ? visit.at : kept.at,
          n: kept.n + 1,
        });
      }
    }
    return out.map(({ day, rows }) => ({
      day,
      visits: [...rows.values()].sort((a, b) => b.at.localeCompare(a.at)),
    }));
  }, [visits]);

  if (!days.length) {
    return (
      <p className={styles.empty}>
        Nothing completed yet. Pages appear here when you mark them complete,
        not when you open them.
      </p>
    );
  }

  return (
    <div className={styles.history}>
      {days.map(({ day, visits: entries }) => (
        <section key={day} className={styles.historyDay}>
          <h3 className={styles.historyHeading}>
            {dayHeading(day, now)}
            <span className={styles.historyCount}>
              {entries.length} problem{entries.length === 1 ? '' : 's'}
            </span>
          </h3>
          <ul className={styles.historyList} data-editing={editing}>
            {entries.map((visit) => {
              const band = BAND[visit.page.difficulty];
              return (
                <li
                  key={`${visit.id}-${visit.at}`}
                  className={styles.historyItem}>
                  <Link
                    className={styles.historyRow}
                    to={visit.page.url}
                    style={band ? { '--band': band.tint } : undefined}>
                    <span className={styles.historyTime}>
                      {new Date(visit.at).toLocaleTimeString(undefined, {
                        hour: 'numeric',
                        minute: '2-digit',
                        // 12 hour everywhere, rather than whatever the
                        // browser's locale happens to prefer. The am and pm
                        // are lowercased in CSS, since the locale decides
                        // their case and en-US shouts them.
                        hour12: true,
                      })}
                    </span>
                    <span className={styles.historyTitle}>
                      {visit.page.title}
                    </span>
                    <span className={styles.historyMeta}>
                      {/* Always, not only above one. A row with no number
                        made the reader work out whether that meant once
                        or meant the site was not counting. */}
                      <span
                        className={styles.historyTimes}
                        title={`Completed ${timesLabel(
                          Math.max(1, counts(visit.id))
                        )} in total`}>
                        {Math.max(1, counts(visit.id))}&times;
                      </span>
                      {band && (
                        <span className={styles.historyDiff}>{band.word}</span>
                      )}
                      <span className={styles.historyGroup}>
                        {groups[visit.page.group]?.label || ''}
                      </span>
                    </span>
                  </Link>
                  {/* A sibling of the link, never a child of it: a button
                    inside an anchor is invalid markup and, worse, a click
                    that navigates and asks at the same time. */}
                  {editing && (
                    <button
                      type="button"
                      className={styles.historyDelete}
                      onClick={() =>
                        onDelete({
                          id: visit.id,
                          day,
                          n: visit.n,
                          title: visit.page.title,
                          heading: dayHeading(day, now),
                          last: counts(visit.id) <= visit.n,
                        })
                      }
                      aria-label={`Delete ${visit.page.title}, ${dayHeading(
                        day,
                        now
                      )}`}>
                      <svg
                        width="14"
                        height="14"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true">
                        <path d="M3 6h18" />
                        <path d="M8 6V4h8v2" />
                        <path d="M6 6l1 14h10l1-14" />
                        <path d="M10 11v5M14 11v5" />
                      </svg>
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

/**
 * The rule for a field, sitting in the field's own corner.
 *
 * Absolutely placed over the input rather than inside it, because an input
 * cannot have children. Pointer events are off so it never eats a click
 * meant for the box underneath, and it leaves as soon as there is an answer.
 */
function Hint({ show, children }) {
  if (!show) return null;
  return (
    <span className={styles.hint} aria-hidden="true">
      {children}
    </span>
  );
}

/** The editable profile. Everything in it is optional except turning up. */
/*
 * The fold keeps the head and hides the eight fields behind it.
 *
 * Measured on a 375 pixel screen, this form is 863 pixels tall, which
 * is more than the screen it is on, and it is the first thing on the
 * page. A reader opening their own progress scrolled past a page of
 * empty text boxes before reaching a single figure, and the first one
 * did not appear until 957.
 *
 * Folded rather than moved to the bottom. Moving it only makes the
 * same 863 pixels arrive later, and the head is worth keeping at the
 * top: it is your page, so your face and your name belong on it.
 * Nothing is lost by folding, because the tab that exists to reach
 * this form passes at=profile, and that opens it on the way in.
 *
 * Phones only. On a laptop there is room for the whole thing, so no
 * control to unfold it is drawn and the fields are always out.
 */
function ProfileForm({ profile, onSave, user, cloud, folded, onToggle }) {
  const [draft, setDraft] = useState(profile);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef(null);

  // Follows the stored profile until it is edited, so a sync arriving from
  // another device is not overwritten by a field filled in before it landed.
  useEffect(() => setDraft(profile), [profile.updatedAt]);

  const set = (key) => (event) => {
    setDraft((current) => ({ ...current, [key]: event.target.value }));
    setSaved('');
    setError('');
  };

  const onPickFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      onSave({ avatar: await fileToAvatar(file) });
    } catch (err) {
      setError(err?.message || 'That picture could not be used.');
    } finally {
      setBusy(false);
    }
  };

  const submit = async (event) => {
    event.preventDefault();
    const wanted = draft.username.trim().toLowerCase();

    const problem = checkUsername(wanted);
    if (problem) {
      setError(problem);
      return;
    }

    setError('');
    setSaving(true);
    try {
      // Only when it changed. Re-saving a bio should not cost a round trip,
      // and claiming a name you already hold is a no-op worth not making.
      if (wanted !== (profile.username || '')) {
        const result = await cloud.claimHandle(wanted);
        if (!result.ok) {
          setError('That username is taken. Try another.');
          return;
        }
        setSaved(result.reserved ? 'Saved. Username reserved.' : 'Saved.');
      } else {
        setSaved('Saved.');
      }

      const patch = {
        name: draft.name.trim(),
        username: wanted,
        bio: draft.bio.trim(),
        location: draft.location.trim(),
      };
      for (const link of PROFILE_LINKS) {
        patch[link.key] = (draft[link.key] || '').trim();
      }
      onSave(patch);
    } finally {
      setSaving(false);
    }
  };

  const picture =
    profile.avatar ||
    user?.user_metadata?.avatar_url ||
    user?.user_metadata?.picture ||
    '';
  const initials = initialsFor(profile.name || profile.username, '');

  return (
    <form
      className={styles.profileForm}
      onSubmit={submit}
      data-folded={folded || undefined}>
      <div className={styles.profileHead}>
        <button
          type="button"
          className={styles.pictureButton}
          onClick={() => fileRef.current?.click()}
          disabled={busy}>
          {picture ? (
            <img className={styles.avatar} src={picture} alt="" />
          ) : (
            <span
              className={styles.avatar}
              data-initials={initials ? 'true' : 'false'}>
              {initials || ' '}
            </span>
          )}
          <span className={styles.pictureHint}>
            {busy ? 'Resizing' : 'Change'}
          </span>
        </button>

        {/* Phones only. Named Edit rather than Expand because editing
            is what is behind it, and because the history section two
            cards down already calls its own version of this Edit. */}
        {onToggle && (
          <button
            type="button"
            className={styles.profileToggle}
            data-on={folded ? undefined : true}
            aria-expanded={folded ? 'false' : 'true'}
            onClick={onToggle}>
            {folded ? 'Edit' : 'Close'}
          </button>
        )}

        <div className={styles.profileWho}>
          <h2 className={styles.profileName}>{displayNameFor(profile, user)}</h2>

          {/* Which account this is, named, with the provider shown. A page
              about who you are should say who the site thinks you are. */}
          {cloud.enabled && user ? (
            <p className={styles.account}>
              <GoogleMark className={styles.accountMark} />
              <span className={styles.accountEmail}>{user.email}</span>
            </p>
          ) : (
            <p className={styles.profileSub}>
              {profile.reader ? `Reader #${profile.reader}` : ''}
            </p>
          )}

          {cloud.enabled && (
            <div className={styles.authRow}>
              <button
                type="button"
                className={styles.authButton}
                onClick={cloud.switchAccount}>
                Switch account
              </button>
              <button
                type="button"
                className={styles.authButton}
                onClick={cloud.guestMode}>
                Continue as guest
              </button>
              <button
                type="button"
                className={`${styles.authButton} ${styles.authLeave}`}
                onClick={cloud.leave}>
                Sign out
              </button>
            </div>
          )}

          {/* The one case where none of the above can be true. Said here
              because this is where somebody comes looking for it. */}
          {!cloud.enabled && (
            <p className={styles.profileSub}>
              This build has no Supabase project configured, so there is no
              account to sign in to. Progress is kept in this browser.
            </p>
          )}

          {/* Only shown when it is not the boring answer. A sync that quietly
              stops working is the one failure a reader has to be told about,
              because everything else on the page keeps looking fine. */}
          {cloud.enabled && user && cloud.status === 'error' && (
            <p className={styles.syncError}>
              {cloud.error || 'Could not sync. Your progress here is safe.'}
            </p>
          )}
        </div>
      </div>

      <input
        ref={fileRef}
        type="file"
        accept={ACCEPTED_TYPES}
        className={styles.file}
        onChange={onPickFile}
      />

      {cloud.usernameConflict && (
        <p className={styles.conflict}>
          Somebody else took that username before this account could. Pick
          another one.{' '}
          <button
            type="button"
            className={styles.quiet}
            onClick={cloud.clearUsernameConflict}>
            Dismiss
          </button>
        </p>
      )}

      {!folded && (
        <>
          <div className={styles.fields}>
            <label className={styles.field}>
              <span className={styles.fieldLabel}>Display name</span>
              <Hint show={!draft.name}>optional</Hint>
              <input
                className={styles.input}
                value={draft.name}
                maxLength={40}
                placeholder="Jaicharan Y"
                onChange={set('name')}
              />
            </label>

            <label className={styles.field}>
              <span className={styles.fieldLabel}>Username</span>
              {/* The one field with a rule worth knowing before you type. */}
              <Hint show={!draft.username}>unique</Hint>
              <div className={styles.prefixed}>
                <span className={styles.prefix}>@</span>
                <input
                  className={styles.input}
                  value={draft.username}
                  maxLength={20}
                  placeholder="jaicharan"
                  autoComplete="off"
                  spellCheck="false"
                  onChange={set('username')}
                />
              </div>
            </label>

            <label className={styles.field}>
              <span className={styles.fieldLabel}>Location</span>
              <Hint show={!draft.location}>optional</Hint>
              <input
                className={styles.input}
                value={draft.location}
                maxLength={60}
                placeholder="Bengaluru, India"
                onChange={set('location')}
              />
            </label>

            <label className={styles.field}>
              <span className={styles.fieldLabel}>Bio</span>
              <Hint show={!draft.bio}>optional</Hint>
              <input
                className={styles.input}
                value={draft.bio}
                maxLength={280}
                placeholder="swe @ solarwinds"
                onChange={set('bio')}
              />
            </label>

            {/* One box per place somebody might be, rather than one box called
                Contact that asks them to invent a format. */}
            {PROFILE_LINKS.map((link) => (
              <label key={link.key} className={styles.field}>
                <span className={styles.fieldLabel}>{link.label}</span>
                <Hint show={!draft[link.key]}>optional</Hint>
                <input
                  className={styles.input}
                  value={draft[link.key] || ''}
                  maxLength={200}
                  placeholder={link.placeholder}
                  autoComplete="off"
                  spellCheck="false"
                  onChange={set(link.key)}
                />
              </label>
            ))}
          </div>

          {error && <p className={styles.error}>{error}</p>}

          <div className={styles.formFoot}>
            <button type="submit" className={styles.save} disabled={saving}>
              {saving ? 'Saving' : 'Save profile'}
            </button>
            {saved && <span className={styles.savedNote}>{saved}</span>}
            {profile.avatar && (
              <button
                type="button"
                className={styles.quiet}
                onClick={() => onSave({ avatar: '' })}>
                Remove picture
              </button>
            )}
          </div>
        </>
      )}
    </form>
  );
}

export default function Progress() {
  const { ready, store, updateProfile, completionCount, deleteCompletions } =
    useProgress();
  const cloud = useCloudSync();
  const { canSave, resolving } = useSession();
  const { user } = cloud;
  const location = useLocation();

  /*
   * Deleting history is two deliberate acts, not one.
   *
   * `editing` is off until the reader has read what deleting costs, so the
   * delete buttons are not sitting under the cursor of somebody who came to
   * look at their week. `prompt` is whichever question is open: the one that
   * turns editing on, or the one that names a single entry.
   */
  const [editing, setEditing] = useState(false);

  // The profile form is folded on a phone and open on a laptop, so this
  // is a width question rather than a touch one. useWindowSize answers
  // "ssr" while prerendering, which is not "mobile", so the server draws
  // the unfolded form; nothing hydrates against it, because the whole
  // dashboard waits for the store to load before it renders at all.
  const narrow = useWindowSize() === 'mobile';
  const [profileOpen, setProfileOpen] = useState(false);
  const [prompt, setPrompt] = useState(null);

  // Deleting the last entry takes the Done button away with the list, so
  // editing would be left switched on with no way to switch it off, and the
  // next page finished would arrive with a delete button beside it and no
  // warning read.
  const anyHistory = (store?.history || []).length > 0;
  useEffect(() => {
    if (!anyHistory) setEditing(false);
  }, [anyHistory]);

  // The heatmap needs today's date, which must not be read during render on a
  // prerendered page: the server would stamp it with the build date.
  const [endDay, setEndDay] = useState(null);
  useEffect(() => setEndDay(today()), []);

  // Arriving from a navbar control scrolls to the section it stands for.
  // Waits for `ready`, or it would scroll to a section that has not been
  // filled in yet and land in the wrong place.
  useEffect(() => {
    if (!ready) return;
    const wanted = new URLSearchParams(location.search).get('at');
    if (!SECTIONS.includes(wanted)) return;
    if (wanted === 'profile') setProfileOpen(true);
    const target = document.getElementById(`csf-${wanted}`);
    if (target) target.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [location.search, ready]);

  const summary = useMemo(() => summarise(store, manifest), [store]);
  const activity = useMemo(() => activityStats(store), [store]);
  const level = useMemo(
    () => levelFromSeconds(activity.totalSeconds),
    [activity]
  );
  const breakdown = useMemo(
    () => difficultyBreakdown(store, manifest),
    [store]
  );

  const profile = store?.profile || {};

  // Without an account there is no progress to show, so the page is the
  // invitation rather than a dashboard of zeros wearing somebody's name.
  if (!canSave) {
    return (
      <Layout
        title="Your Progress"
        description="Track how much of TopDown CS you have worked through.">
        <main className={styles.page} data-ready={resolving ? 'false' : 'true'}>
          <SignInPrompt />
        </main>
      </Layout>
    );
  }

  return (
    <Layout
      title="Your Progress"
      description="Track how much of TopDown CS you have worked through.">
      <main className={styles.page} data-ready={ready ? 'true' : 'false'}>
        <section id="csf-profile" className={styles.card}>
          <ProfileForm
            profile={profile}
            onSave={updateProfile}
            user={user}
            cloud={cloud}
            folded={narrow && !profileOpen}
            onToggle={narrow ? () => setProfileOpen((open) => !open) : null}
          />
        </section>

        <section id="csf-standing" className={styles.card}>
          <div className={styles.standing}>
            <DifficultyRing
              breakdown={breakdown}
              done={summary.completedPages}
              total={summary.totalPages}
            />

            <div className={styles.bars}>
              {/* Level and rank each get the full width of the card rather
                  than a column of eight rows under the profile. */}
              <div className={styles.barBlock}>
                <div className={styles.barHead}>
                  <span className={styles.barLabel}>Level</span>
                  <span className={styles.barValue}>{level.level}</span>
                  <span className={styles.barMeta}>
                    {describeNextLevel(level) || 'Top level reached'}
                  </span>
                </div>
                <div className={styles.bar}>
                  <div
                    className={styles.barFill}
                    style={{ width: `${level.percent}%` }}
                  />
                </div>
                <p className={styles.barNote}>
                  {formatDuration(activity.totalSeconds)} read
                </p>
              </div>

              <div className={styles.barBlock}>
                <RankLadder points={summary.completedPoints} />
                <p className={styles.barNote}>
                  {summary.completedPoints} of {summary.totalPoints} points
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Third in the DOM so that when the gutter is too narrow to hold
            it, it stacks straight after the standing card it belongs to.
            Wide, it is lifted into the second column and spans the page. */}
        <RankRail points={summary.completedPoints} />

        <section id="csf-activity" className={styles.card}>
          {/* No numbers here. Pages, read time and active days are all
              on the home panel already, and a reader who wants the count
              rather than the shape of the year is better served there.
              The grid is the explanation. */}
          <div className={styles.sectionHead}>
            <h2 className={styles.cardTitle}>Activity</h2>
          </div>
          <YearHeatmap activity={store?.activity} endDay={endDay} />
        </section>

        <section id="csf-history" className={styles.card}>
          <div className={styles.sectionHead}>
            <h2 className={styles.cardTitle}>History</h2>
            <div className={styles.sectionTools}>
              <span className={styles.sectionMeta}>
                {(store?.history || []).length} recent completion
                {(store?.history || []).length === 1 ? '' : 's'}
              </span>
              {canSave && anyHistory && (
                <button
                  type="button"
                  className={styles.editToggle}
                  data-on={editing || undefined}
                  onClick={() =>
                    editing ? setEditing(false) : setPrompt({ kind: 'edit' })
                  }>
                  {editing ? 'Done' : 'Edit'}
                </button>
              )}
            </div>
          </div>
          <History
            visits={store?.history || []}
            groups={manifest.groups}
            counts={completionCount}
            editing={editing || undefined}
            onDelete={(entry) => setPrompt({ kind: 'row', ...entry })}
          />
        </section>

        {prompt?.kind === 'edit' && (
          <Confirm
            title="Before you edit your history"
            confirmLabel="I understand"
            onCancel={() => setPrompt(null)}
            onConfirm={() => {
              setPrompt(null);
              setEditing(true);
            }}>
            <p>
              A delete button appears beside every entry. Deleting one is
              permanent. There is no undo, and this history is not kept anywhere
              else.
            </p>
            <p>
              It takes the progress with it. The completions come off your total
              and off that day in your activity, and a problem left with none
              goes back to unsolved.
            </p>
          </Confirm>
        )}

        {prompt?.kind === 'row' && (
          <Confirm
            title="Delete this entry?"
            confirmLabel="Delete permanently"
            danger
            onCancel={() => setPrompt(null)}
            onConfirm={() => {
              deleteCompletions(prompt.id, prompt.day);
              setPrompt(null);
            }}>
            <p className={styles.dialogLead}>
              <strong>{prompt.title}</strong>
              <span className={styles.dialogWhen}>{prompt.heading}</span>
            </p>
            <p>
              {prompt.n === 1
                ? 'This erases the completion recorded that day'
                : `This erases all ${prompt.n} completions recorded that day`}
              , for good. Your count for this problem drops by {prompt.n} and
              that day loses {prompt.n} in your activity.
            </p>
            {prompt.last && (
              <p className={styles.dialogWarn}>
                It is the only completion on record, so this problem goes back
                to unsolved and its tick comes off.
              </p>
            )}
          </Confirm>
        )}
      </main>
    </Layout>
  );
}
