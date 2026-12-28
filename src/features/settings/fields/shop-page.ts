import { long, words, type Field } from '../field-types.ts';

// The shop page, and the page where visitors try the design pages. Both are switched on under "Website".
export const shopPageFields = {
  currency: { type: 'choice', group: 'shop', label: 'Currency of the prices', options: { CAD: 'Canadian dollars', USD: 'US dollars' }, start: 'CAD', shopOnly: true },
  shopTitle: { ...words('shop', 'Shop: heading', 'Lamps made for one person'), shopOnly: true },
  shopText: { ...long('shop', 'Shop: explanation', 'Each lamp is drawn for you, engraved in clear acrylic and lit from below. You see the design before we engrave it.'), shopOnly: true },
  orderButton: { ...words('shop', 'Shop: order button', 'Send my order'), shopOnly: true },
  paymentText: { ...long('shop', 'Shop: about payment, above the order button', 'You pay nothing now. We write to you by email about payment and delivery before we start.', 'This site takes no payments. Say here how it works in your shop.'), shopOnly: true },
  thanksTitle: { ...words('shop', 'After an order: heading', 'Thank you, we have your order'), shopOnly: true },
  thanksText: { ...long('shop', 'After an order: explanation', 'We write to you by email about payment and delivery, and tell you when your design is ready. Keep this code: it opens your design.'), shopOnly: true },
  tryTitle: { ...words('shop', 'Trying designs: heading', 'Design your own'), shopOnly: true },
  tryText: { ...long('shop', 'Trying designs: explanation', 'Play as much as you like. Nothing is ordered or saved until you say so.'), shopOnly: true },
  tryOrder: { ...words('shop', 'Trying designs: order button', 'Order this design'), shopOnly: true },
  tryPrivacy: { ...long('shop', 'Trying designs: about privacy, for maps and skies', 'The map comes from OpenStreetMap, so its servers see the area you look at and your network address. Your texts are not sent to them.'), shopOnly: true },
} as const satisfies Record<string, Field>;
