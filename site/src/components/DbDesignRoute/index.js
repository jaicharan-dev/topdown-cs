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
import SectionRoute from '@site/src/components/SectionRoute';

export const DB_DESIGN_GROUPS = ['database-design'];

const QUESTIONS = [
  {
    id: '1-wallet-payment-system',
    label: 'Digital Wallet',
    accent: '#38bdf8',
  },
  {
    id: '4-expense-splitting-splitwise',
    label: 'Splitwise',
    accent: '#a78bfa',
  },
  {
    id: '5-food-delivery-swiggy-zomato',
    label: 'Food Delivery',
    accent: '#fb923c',
  },
  {
    id: '6-cab-booking-uber-ola',
    label: 'Ride Hailing',
    accent: '#4ade80',
  },
  {
    id: '7-stock-trading-zerodha-groww',
    label: 'Stock Trading',
    accent: '#facc15',
  },
  {
    id: '8-ecommerce-amazon-flipkart',
    label: 'E-Commerce',
    accent: '#fb7185',
  },
];

export default function DbDesignRoute() {
  return (
    <SectionRoute
      title="Schema design"
      timeGroups={DB_DESIGN_GROUPS}
      groups={[
        {
          title: 'A suggested order',
          note: 'Any of them stands alone. The wallet is the shortest and sets up what the others reuse.',
          items: QUESTIONS,
        },
      ]}
    />
  );
}
