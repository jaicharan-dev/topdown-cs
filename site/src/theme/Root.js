/**
 * Wraps the entire app.
 *
 * Docusaurus mounts Root once and keeps it mounted across client side
 * navigation, which makes it the only correct home for anything that has to
 * survive moving between pages. The time tracker lives here for exactly that
 * reason: hanging it off a page component would restart the timer, and drop
 * whatever it had not yet flushed, every time somebody clicked a link.
 *
 * So does the account session. The navbar, the tick at the foot of every doc
 * page and the progress page all want it at the same time, and before it was
 * a provider each of them opened its own auth listener and its own debounce
 * timer, so one local change set two or three merges racing each other.
 *
 * And so does the progress store, for the same reason and after the same
 * mistake: a design page carries five checkpoints, a resume banner and the
 * tick at the foot, which with the navbar came to nine copies of one store.
 */

import React from 'react';
import { CloudSyncProvider } from '@site/src/hooks/useCloudSync';
import { ProgressProvider } from '@site/src/hooks/useProgress';
import useCurrentPage from '@site/src/hooks/useCurrentPage';
import useSession from '@site/src/hooks/useSession';
import useTimeOnSite from '@site/src/hooks/useTimeOnSite';
import RankUp from '@site/src/components/RankUp';

export default function Root({ children }) {
  return (
    <CloudSyncProvider>
      <ProgressProvider>
        <Recorder>{children}</Recorder>
      </ProgressProvider>
    </CloudSyncProvider>
  );
}

/**
 * Everything that watches and writes.
 *
 * A separate component because it reads the session, and a component cannot
 * consume a context it is itself providing.
 */
function Recorder({ children }) {
  const page = useCurrentPage();
  const { canSave } = useSession();

  // Reading time is credited to the section being read, so a heading can say
  // how long went into that subject rather than into the site as a whole.
  // Nothing is counted at all without an account to count it against.
  useTimeOnSite(page ? page.group : '', canSave);

  // Opening a page used to be written to the history from here. It is not
  // any more: the history records what was finished, and finishing is a
  // button the reader presses, so the only thing that writes a row is the
  // press. Forty glanced-at pages burying the four that were read was the
  // whole complaint.

  // The rank announcement mounts here for the same reason as everything
  // else in this file. A rank is earned by pressing the tick at the foot of
  // a doc page, so hanging it off the progress page would mean a reader
  // only ever heard about it the next time they went looking.
  return (
    <>
      {children}
      <RankUp />
    </>
  );
}
