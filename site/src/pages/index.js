import Layout from '@theme/Layout';
import ContinueReading from '@site/src/components/ContinueReading';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import { useHistory, useLocation } from '@docusaurus/router';
import React, { useCallback, useEffect, useState } from 'react';
import CsRoadmap, { CS_GROUPS } from '../components/CsRoadmap';
import DbDesignRoadmap, {
  DB_DESIGN_GROUPS,
  DB_DESIGN_COLLECTIONS,
} from '../components/DbDesignRoadmap';
import SystemDesignRoadmap, {
  SYSTEM_DESIGN_GROUPS,
} from '../components/SystemDesignRoadmap';
import DsaRoadmap from '../components/DsaRoadmap';
import SqlRoadmap, {
  SQL_GROUPS,
  SQL_COLLECTIONS,
} from '../components/SqlRoadmap';
import HomeStats from '@site/src/components/HomeStats';
import manifest from '@site/src/data/contentManifest.json';
import useProgress from '@site/src/hooks/useProgress';
import { checkpointsFor, summarise } from '@site/src/lib/progressStore';

/* The flash on a section bar is offset per tab, so the column reads as
   five separate marks rather than one wave running down it. Defined in
   custom.css beside the animation itself. */
const SHEEN_STAGGER = ['', 'csf-sheen--b', 'csf-sheen--c', 'csf-sheen--d', 'csf-sheen--e'];

/**
 * The homepage tabs.
 *
 * Data driven because the plan is for this list to grow: SQL, ML, deep
 * learning and the rest each want a tab rather than another column. Adding
 * one should be an entry here and a panel below, not a layout change.
 *
 * `groups` names the manifest groups a tab covers, which drives the progress
 * readout on the tab itself.
 */
/* DSA leads, and so the bare homepage opens on it. It is the section
   people arrive for, and it was sitting behind one they had to click past
   to reach it. */
const TABS = [
  { id: 'dsa', label: 'DSA', groups: ['dsa'] },
  { id: 'cs', label: 'CS Fundamentals', groups: CS_GROUPS },
  {
    id: 'db-design',
    label: 'DB Design',
    groups: DB_DESIGN_GROUPS,
    collections: DB_DESIGN_COLLECTIONS,
  },
  { id: 'system-design', label: 'System Design', groups: SYSTEM_DESIGN_GROUPS },
  { id: 'sql', label: 'SQL', groups: SQL_GROUPS, collections: SQL_COLLECTIONS },
];

const DEFAULT_TAB = TABS[0].id;

function useHomeTabs() {
  const history = useHistory();
  const location = useLocation();
  const [active, setActive] = useState(DEFAULT_TAB);

  const wanted = new URLSearchParams(location.search).get('tab') || '';

  // ?tab, not a hash. onBrokenAnchors only knows about headings in MDX, so
  // an id a React page owns is reported as broken on every build and on
  // every page that links to it.
  //
  // The tab is read after hydration, never during render: reading it while
  // rendering would make the prerendered markup and the first client render
  // disagree whenever somebody opens a link to a tab.
  //
  // It follows the router rather than listening for an event, because a
  // pushState navigation fires none. The drawer's section links are ordinary
  // links, and without this they would change the URL and leave the page
  // showing the tab it had before.
  useEffect(() => {
    setActive(TABS.some((tab) => tab.id === wanted) ? wanted : DEFAULT_TAB);
  }, [wanted]);

  const select = useCallback(
    (id) => {
      setActive(id);
      // Through the router, not history.replaceState: a raw replaceState
      // leaves the router's own location behind, and then a link to a
      // section looks like a navigation to where we already are and changes
      // nothing. Replace rather than push, so Back leaves the page instead
      // of walking through every tab somebody tried.
      history.replace({
        pathname: location.pathname,
        search: id === DEFAULT_TAB ? '' : `?tab=${id}`,
      });
    },
    [history, location.pathname]
  );

  return [active, select];
}

export default function Home() {
  const {siteConfig} = useDocusaurusContext();
  const {store} = useProgress();
  const [activeTab, selectTab] = useHomeTabs();

  // Before hydration this is all zeros, so nothing is coloured in and the
  // server markup and the first client render agree.
  const summary = React.useMemo(() => summarise(store, manifest), [store]);

  /**
   * Totals for a tab, so each tab can show how far along its own content is.
   *
   * Tabs hide things: before them you could see your CS and DSA progress side
   * by side, and now you cannot. The readout on each tab gives that back.
   */
  const tabProgress = (tab) => {
    const groups = new Set(tab.groups);

    // A tab may also claim pages by id, through a collection, which is how
    // SQL counts the ten DBMS pages that are as much SQL as they are DBMS.
    // Those pages belong to the CS tab as well and are counted there too,
    // on purpose: each tab answers "how much of this subject have I done",
    // and the same page can honestly be part of two subjects. The site
    // total is unaffected, because summarise() walks the pages once rather
    // than adding the tabs up.
    const claimed = new Set();
    for (const key of tab.collections || []) {
      for (const id of manifest.collections[key]?.members || []) claimed.add(id);
    }

    let done = 0;
    let total = 0;

    // Counted in checkpoints where a page has them, pages where it does
    // not. A tab whose six pages are fifty thousand words would otherwise
    // read 0/6 for most of a week's work, while the map beside it showed
    // one of those pages four fifths filled. One number per tab, and it is
    // the one the map is drawing.
    for (const page of manifest.pages) {
      // A page in the tab's own group, or borrowed by one of its
      // collections. Set membership keeps a local theory page that is both
      // from being counted twice.
      if (!groups.has(page.group) && !claimed.has(page.id)) continue;
      const marks = page.checkpoints ? page.checkpoints.length : 0;
      if (marks) {
        total += marks;
        done += Math.min(marks, Object.keys(checkpointsFor(store, page.id)).length);
      } else {
        total += 1;
        if (summary.groups[page.group] && store?.completed?.[page.id]) done += 1;
      }
    }

    return { done, total };
  };

  const onTabKeyDown = (event) => {
    const index = TABS.findIndex((tab) => tab.id === activeTab);
    let next = null;
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight')
      next = (index + 1) % TABS.length;
    else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft')
      next = (index - 1 + TABS.length) % TABS.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = TABS.length - 1;
    if (next === null) return;
    event.preventDefault();
    selectTab(TABS[next].id);
    const el = document.getElementById(`csf-tab-${TABS[next].id}`);
    if (el) el.focus();
  };

  return (
    <Layout
      title="Interview-Ready CS Fundamentals"
      description="Interview-ready CS fundamentals. Not a textbook. Just the answers any interviewer would want to hear."
      wrapperClassName="homepage">

      <main className="csf-tabs">
        <div className="csf-rail">
          <p className="csf-rail__heading">Sections</p>
          <div
            className="csf-tablist"
            role="tablist"
            aria-label="Content sections"
            aria-orientation="vertical">
            {TABS.map((tab, i) => {
              const { done, total } = tabProgress(tab);
              const ratio = total > 0 ? Math.min(1, done / total) : 0;
              const selected = tab.id === activeTab;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  id={`csf-tab-${tab.id}`}
                  className="csf-tab"
                  aria-selected={selected}
                  aria-controls={`csf-panel-${tab.id}`}
                  /* Only the selected tab is in the tab order; the arrow keys
                     move between them, which is how a tablist is expected to
                     behave. */
                  tabIndex={selected ? 0 : -1}
                  onClick={() => selectTab(tab.id)}
                  onKeyDown={onTabKeyDown}>
                  <span className="csf-tab__row">
                    <span className="csf-tab__label">{tab.label}</span>
                    {total > 0 ? (
                      <span className="csf-tab__count">
                        {done}/{total}
                      </span>
                    ) : (
                      /* A tab with nothing behind it yet says so, rather
                         than showing a blank where every other tab has a
                         number and looking like a loading failure. */
                      <span className="csf-tab__soon">Soon</span>
                    )}
                  </span>
                  {total > 0 && (
                    /* The track is drawn even at zero, so the tab shows how
                       much is left as well as how much is done. */
                    <span className="csf-tab__track" aria-hidden="true">
                      <span
                        /* The flash only goes on a bar with something in
                           it, and each tab is offset from the one above so
                           the column does not pulse in unison. */
                        className={`csf-tab__fill${
                          ratio > 0 ? ` csf-sheen ${SHEEN_STAGGER[i % 5]}` : ''
                        }`}
                        style={{ width: `${ratio * 100}%` }}
                      />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Where you left off. Before the panels so that stacked on a
            phone it reads above the map, and taken out of the grid
            entirely above the drawer breakpoint, because this grid has
            three columns on a laptop and a third child would land in
            the right hand gutter rather than nowhere. */}
        <ContinueReading />

        {/* Every panel stays in the markup and is hidden rather than
            unmounted, so all of the content is in the prerendered HTML for
            search engines and for anyone landing on a linked tab. */}
        <div className="csf-tabpanels">
          <div
            role="tabpanel"
            id="csf-panel-dsa"
            aria-labelledby="csf-tab-dsa"
            className="csf-tabpanel"
            hidden={activeTab !== 'dsa'}>
            <DsaRoadmap />
          </div>

          <div
            role="tabpanel"
            id="csf-panel-cs"
            aria-labelledby="csf-tab-cs"
            className="csf-tabpanel"
            hidden={activeTab !== 'cs'}>
            <CsRoadmap />
          </div>

          <div
            role="tabpanel"
            id="csf-panel-db-design"
            aria-labelledby="csf-tab-db-design"
            className="csf-tabpanel"
            hidden={activeTab !== 'db-design'}>
            <DbDesignRoadmap />
          </div>

          <div
            role="tabpanel"
            id="csf-panel-system-design"
            aria-labelledby="csf-tab-system-design"
            className="csf-tabpanel"
            hidden={activeTab !== 'system-design'}>
            <SystemDesignRoadmap />
          </div>

          <div
            role="tabpanel"
            id="csf-panel-sql"
            aria-labelledby="csf-tab-sql"
            className="csf-tabpanel"
            hidden={activeTab !== 'sql'}>
            <SqlRoadmap />
          </div>
        </div>

        {/* Third column. It was reserved and empty, to balance the rail so
            the canvas sits on the page's centre line; the balance is the
            same now that there is something in it. */}
        <HomeStats />
      </main>
    </Layout>
  );
}
