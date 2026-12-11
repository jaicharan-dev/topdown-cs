/**
 * System design, as cards in three groups.
 *
 * The thing worth knowing before reading this file: about a third of a
 * system design syllabus was already on this site, filed under CS
 * fundamentals. The CN lanes cover proxies, load balancers, CDNs, DNS,
 * TLS, HTTP versions, WebSockets, HTTP caching and idempotency keys. The
 * DBMS lanes cover CAP, eventual consistency, replication, sharding, shard
 * keys and hotspots, isolation levels and crash recovery.
 *
 * So this section does not teach load balancers again. It points at those
 * lanes instead, as a third group of cards drawn with a dashed edge and
 * labelled as living in another tab, because a card that looked like the
 * others would not say so.
 *
 * Those lanes are deliberately NOT in the tab's own groups. One page has
 * one id, so finishing a CN page anywhere ticks it everywhere, and
 * counting them here as well would open this tab at 40% for somebody who
 * has not read a word of system design. In interview prep that is the
 * dangerous direction to be wrong in: it tells somebody they are ready.
 *
 * This was a flowchart until it was three parallel columns with nothing
 * crossing between them, which is a list drawn with lines. Grouped cards
 * say the same thing without pretending there is an order.
 */

import React from 'react';
import SectionRoute from '@site/src/components/SectionRoute';

/** Only this section's own groups. See the note above on the borrowed ones. */
export const SYSTEM_DESIGN_GROUPS = ['sd-essential', 'sd-designs'];

const CONCEPTS = [
  {
    id: '1-back-of-the-envelope',
    label: 'Estimation',
    accent: '#818cf8',
  },
  {
    id: '2-caching-strategies',
    label: 'Caching',
    accent: '#2dd4bf',
  },
  {
    id: '3-rate-limiting',
    label: 'Rate Limiting',
    accent: '#fbbf24',
  },
  {
    id: '4-queues-and-async',
    label: 'Queues & Async',
    accent: '#fb7185',
  },
];

const QUESTIONS = [
  {
    id: '1-url-shortener',
    label: 'URL Shortener',
    accent: '#f472b6',
  },
  {
    id: '2-news-feed',
    label: 'News Feed',
    accent: '#c084fc',
  },
  {
    id: '3-chat-system',
    label: 'Chat',
    accent: '#38bdf8',
  },
];

const GROUNDWORK = [
  {
    group: 'cn-essential',
    label: 'Networking',
    href: '/docs/cn-essential/9-proxy-load-balancer-cdn',
    accent: '#38bdf8',
  },
  {
    group: 'cn-additional',
    label: 'Web & APIs',
    href: '/docs/cn-additional/5-api-idempotency',
    accent: '#a78bfa',
  },
  {
    group: 'dbms-additional',
    label: 'Data at Scale',
    href: '/docs/dbms-additional/30-cap-theorem-sql-vs-nosql',
    accent: '#4ade80',
  },
];

export default function SystemDesignRoute() {
  return (
    <SectionRoute
      title="System design"
      timeGroups={SYSTEM_DESIGN_GROUPS}
      groups={[
        {
          title: 'The vocabulary',
          note: 'Read these first; every question below assumes them.',
          items: CONCEPTS,
        },
        {
          title: 'The questions',
          note: 'Worked one decision at a time, in any order.',
          items: QUESTIONS,
        },
        {
          title: 'Groundwork',
          note: 'Already on this site, under CS Fundamentals. Not counted here.',
          items: GROUNDWORK,
          offRoute: true,
        },
      ]}
    />
  );
}
