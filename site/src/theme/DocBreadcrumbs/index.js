/**
 * The breadcrumb, with the section name doing a job.
 *
 * A category in the middle of a breadcrumb has no page of its own, so the
 * theme renders it as a plain span: "Arrays & Hashing" sat there naming
 * where you were and leading nowhere. On a phone that was the only thing on
 * screen that knew the section, while the way to the section's other pages
 * was three unlabelled lines in the navbar whose aria-label read "Toggle
 * navigation bar".
 *
 * So the dead label is the control. Pressing it opens the drawer, which on a
 * doc page already arrives showing the section's page list rather than the
 * site menu. The navbar's own toggle is hidden on phones in custom.css; the
 * drawer keeps its own close button, so there is still a way back out.
 *
 * Both versions of that item are always rendered and the stylesheet picks
 * one, rather than choosing in JS from the sidebar's own state. That state
 * is false during the server render and true after mounting below the
 * breakpoint, and swapping a span for a button on hydration is the kind of
 * mismatch React resolves by keeping what the server sent. display: none
 * also takes the unused one out of the accessibility tree, so a keyboard on
 * a wide screen never lands on a button that would do nothing.
 */

import React from 'react';
import clsx from 'clsx';
import { ThemeClassNames } from '@docusaurus/theme-common';
import { useSidebarBreadcrumbs } from '@docusaurus/plugin-content-docs/client';
import {
  useHomePageRoute,
  useNavbarMobileSidebar,
} from '@docusaurus/theme-common/internal';
import Link from '@docusaurus/Link';
import { translate } from '@docusaurus/Translate';
import HomeBreadcrumbItem from '@theme/DocBreadcrumbs/Items/Home';
import DocBreadcrumbsStructuredData from '@theme/DocBreadcrumbs/StructuredData';
import manifest from '@site/src/data/contentManifest.json';
import useCurrentPage from '@site/src/hooks/useCurrentPage';
import styles from './styles.module.css';

function Chevron() {
  return (
    <svg className={styles.chevron} viewBox="0 0 12 12" aria-hidden="true">
      <path d="M3 4.75 6 7.75 9 4.75" />
    </svg>
  );
}

/** The section name, as the thing that opens the section. */
function ContentsButton({ label }) {
  const sidebar = useNavbarMobileSidebar();

  return (
    <button
      type="button"
      className={clsx('breadcrumbs__link', styles.contents)}
      onClick={sidebar.toggle}
      aria-expanded={sidebar.shown}
      aria-label={translate(
        {
          id: 'csf.breadcrumbs.contents',
          message: '{section}: the pages in this section',
          description: 'Opens the drawer listing a section pages',
        },
        { section: label }
      )}>
      <span>{label}</span>
      <Chevron />
    </button>
  );
}

function BreadcrumbsItemLink({ children, href, isLast }) {
  const className = 'breadcrumbs__link';

  if (isLast) {
    return <span className={className}>{children}</span>;
  }

  if (href) {
    return (
      <Link className={className} href={href}>
        <span>{children}</span>
      </Link>
    );
  }

  // No href and not the page you are on: a section. The one the theme draws
  // as text is kept for wide screens, where the sidebar is already on the
  // page and there is no drawer to open.
  return (
    <>
      <span className={clsx(className, styles.label)}>{children}</span>
      <ContentsButton label={children} />
    </>
  );
}

function BreadcrumbsItem({ children, active, className }) {
  return (
    <li
      className={clsx(
        'breadcrumbs__item',
        { 'breadcrumbs__item--active': active },
        className
      )}>
      {children}
    </li>
  );
}

export default function DocBreadcrumbs() {
  const breadcrumbs = useSidebarBreadcrumbs();
  const homePageRoute = useHomePageRoute();
  const page = useCurrentPage();

  if (!breadcrumbs) {
    return null;
  }

  // Only 236 of the 421 pages have a category above them. The other 185 sit
  // at the root of their sidebar, so their trail is the home icon and the
  // page, and there is no middle item to turn into the control. Their drawer
  // still holds the section's page list, which with the navbar toggle hidden
  // would leave it holding a list nothing could open.
  //
  // So the name comes from the manifest instead, which knows the group every
  // page belongs to, and the control is a crumb of its own. It is inserted
  // before the page rather than appended, because it is the thing the page
  // is inside. The trail handed to the structured data is untouched: this
  // item is a control, not a claim about where the page lives.
  const hasSection = breadcrumbs.some(
    (item, idx) => idx !== breadcrumbs.length - 1 && !item.href
  );
  const group = page && manifest.groups[page.group];
  const insert = !hasSection && group ? group.label : null;

  return (
    <>
      <DocBreadcrumbsStructuredData breadcrumbs={breadcrumbs} />
      <nav
        className={clsx(
          ThemeClassNames.docs.docBreadcrumbs,
          styles.breadcrumbsContainer
        )}
        aria-label={translate({
          id: 'theme.docs.breadcrumbs.navAriaLabel',
          message: 'Breadcrumbs',
          description: 'The ARIA label for the breadcrumbs',
        })}>
        <ul className="breadcrumbs">
          {homePageRoute && <HomeBreadcrumbItem />}
          {breadcrumbs.map((item, idx) => {
            const isLast = idx === breadcrumbs.length - 1;
            const href =
              item.type === 'category' && item.linkUnlisted
                ? undefined
                : item.href;
            return (
              <React.Fragment key={idx}>
                {isLast && insert && (
                  <BreadcrumbsItem className={styles.inserted}>
                    <ContentsButton label={insert} />
                  </BreadcrumbsItem>
                )}
                <BreadcrumbsItem
                  active={isLast}
                  className={isLast ? styles.current : undefined}>
                  <BreadcrumbsItemLink href={href} isLast={isLast}>
                    {item.label}
                  </BreadcrumbsItemLink>
                </BreadcrumbsItem>
              </React.Fragment>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
