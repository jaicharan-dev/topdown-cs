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
import SectionBoard from '@site/src/components/SectionBoard';

/** Only this section's own groups. See the note above on the borrowed ones. */
export const SYSTEM_DESIGN_GROUPS = ['sd-essential', 'sd-designs'];

const CONCEPTS = [
  {
    id: '1-back-of-the-envelope',
    label: 'Estimation',
    hook: 'The two numbers that pick the design, and why reads scale by copying while writes scale by splitting.',
    accent: '#818cf8',
  },
  {
    id: '2-caching-strategies',
    label: 'Caching',
    hook: 'Delete the key, never update it, and the three ways a cache takes the database down with it.',
    accent: '#2dd4bf',
  },
  {
    id: '3-rate-limiting',
    label: 'Rate Limiting',
    hook: 'Four algorithms, the boundary that lets through twice the limit, and where the counter lives once there is more than one server.',
    accent: '#fbbf24',
  },
  {
    id: '4-queues-and-async',
    label: 'Queues & Async',
    hook: 'Exactly-once delivery does not exist, so the design is at-least-once plus idempotent consumers, and the outbox for the dual write.',
    accent: '#fb7185',
  },
];

const QUESTIONS = [
  {
    id: '1-url-shortener',
    label: 'URL Shortener',
    hook: 'An auto-increment id is a public counter, 301 is the status code that deletes your analytics, and the cache quietly becomes the system.',
    accent: '#f472b6',
  },
  {
    id: '2-news-feed',
    label: 'News Feed',
    hook: 'Count deliveries rather than requests, fan out on write until one celebrity breaks it, and notice most of the work reaches nobody.',
    accent: '#c084fc',
  },
  {
    id: '3-chat-system',
    label: 'Chat',
    hook: 'Sized in connections rather than requests, the recipient is never on your machine, and the time it was sent is not an ordering.',
    accent: '#38bdf8',
  },
];

const GROUNDWORK = [
  {
    group: 'cn-essential',
    label: 'Networking',
    hook: 'Proxies, load balancers and CDNs, DNS, TLS, and the HTTP versions. The read path of every design above rests on these.',
    href: '/docs/cn-essential/9-proxy-load-balancer-cdn',
    accent: '#38bdf8',
  },
  {
    group: 'cn-additional',
    label: 'Web & APIs',
    hook: 'WebSockets against polling, HTTP caching and ETags, CORS, sessions against JWT, and idempotency keys.',
    href: '/docs/cn-additional/5-api-idempotency',
    accent: '#a78bfa',
  },
  {
    group: 'dbms-additional',
    label: 'Data at Scale',
    hook: 'CAP and eventual consistency, replication against sharding, shard keys and hotspots, isolation levels, crash recovery.',
    href: '/docs/dbms-additional/30-cap-theorem-sql-vs-nosql',
    accent: '#4ade80',
  },
];

export default function SystemDesignBoard() {
  return (
    <SectionBoard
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
        },
      ]}
    />
  );
}
