/**
 * The schema design questions, as cards.
 *
 * This was a flowchart, and the flowchart was lying. Its wires said the
 * wallet came before Splitwise, which came before stock trading, and none
 * of that is true: these six are independent, and the order was inferred
 * from the fact that the later pages happen to cross-reference the earlier
 * ones. Reading them in any order loses nothing.
 *
 * What is true about them is that they are the longest pages on the site,
 * between twenty and sixty minutes each, which is why the card shows the
 * checkpoints as pips and names the next one. On a page this long, where
 * you stopped is a more useful thing to know than whether you finished.
 *
 * The one real ordering claim the wallet page makes about itself, that it
 * is the shortest and the foundation for the rest, is in the note on the
 * group heading, where it costs nothing and cannot be mistaken for a
 * prerequisite.
 */

import React from 'react';
import SectionBoard from '@site/src/components/SectionBoard';

export const DB_DESIGN_GROUPS = ['database-design'];

const QUESTIONS = [
  {
    id: '1-wallet-payment-system',
    label: 'Digital Wallet',
    hook: 'Money as entries that sum to zero, and why a database transaction gives you atomicity but not correctness.',
    accent: '#38bdf8',
  },
  {
    id: '4-expense-splitting-splitwise',
    label: 'Splitwise',
    hook: 'Who was on the bill and for how much, the penny that will not divide, and debt simplification that is not a SQL problem.',
    accent: '#a78bfa',
  },
  {
    id: '5-food-delivery-swiggy-zomato',
    label: 'Food Delivery',
    hook: 'The receipt outlives the menu, a status column cannot answer "when", and cancel and accept arrive in the same millisecond.',
    accent: '#fb923c',
  },
  {
    id: '6-cab-booking-uber-ola',
    label: 'Ride Hailing',
    hook: 'A trip is a path rather than two points, one ride has many drivers and one winner, and a single fare column cannot survive a dispute.',
    accent: '#4ade80',
  },
  {
    id: '7-stock-trading-zerodha-groww',
    label: 'Stock Trading',
    hook: 'A balance column is not a ledger, the money is blocked before the trade, and one order is not one trade.',
    accent: '#facc15',
  },
  {
    id: '8-ecommerce-amazon-flipkart',
    label: 'E-Commerce',
    hook: 'The payment window, one order across many sellers with many outcomes, and why a coupon counter is not a coupon.',
    accent: '#fb7185',
  },
];

export default function DbDesignBoard() {
  return (
    <SectionBoard
      title="Schema design"
      timeGroups={DB_DESIGN_GROUPS}
      groups={[
        {
          title: 'Six questions, in any order',
          note: 'The wallet is the shortest and sets up the ideas the others reuse.',
          items: QUESTIONS,
        },
      ]}
    />
  );
}
