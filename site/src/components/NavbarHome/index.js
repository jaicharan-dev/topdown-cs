/**
 * Home, at the left end of the bar.
 *
 * The wordmark has always gone home, but nothing says so: a reader deep in
 * the SQL pages has no reason to guess that the site's own name is a way
 * back to the map they came from. This is that way back, said out loud.
 *
 * Where it goes depends on where it is pressed. See src/lib/homeTab.js.
 *
 * Nothing in the drawer. Docusaurus renders every custom navbar item twice
 * below the drawer breakpoint, once in the bar and once inside the menu
 * with `mobile` set, and a Home row in a menu that already lists the five
 * flowcharts by name would be a sixth way to say the same thing.
 */

import React from 'react';
import Link from '@docusaurus/Link';
import useCurrentPage from '@site/src/hooks/useCurrentPage';
import { homeHrefFor, homeLabelFor } from '@site/src/lib/homeTab';
import styles from './styles.module.css';

export default function NavbarHome({ mobile }) {
  const page = useCurrentPage();

  if (mobile) return null;

  const label = homeLabelFor(page);

  return (
    <Link
      to={homeHrefFor(page)}
      className={`csf-nav-item csf-nav-item--icon csf-home-item ${styles.home}`}
      aria-label={label}
      title={label}>
      <svg
        className={styles.icon}
        viewBox="0 0 16 16"
        aria-hidden="true"
        focusable="false">
        {/* A doorway rather than a solid block, so the shape still reads as
            a house at fourteen pixels instead of as a pentagon. */}
        <path d="M8 1.5 1.5 7.2V14h4.6V9.6h3.8V14h4.6V7.2Z" />
      </svg>
    </Link>
  );
}
