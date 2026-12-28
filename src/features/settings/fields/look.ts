import { color, type Field } from '../field-types.ts';

// How the shop and its lamps look.
export const lookFields = {
  glow: { type: 'color', group: 'light', label: 'Colour of the light', start: '#ffecd1', hint: 'The colour of the LEDs in every picture, also of lamps made before, and of the buttons on dark backgrounds. Starts as warm white. A design can have its own light, chosen on its design page.' },

  shopName: { type: 'text', group: 'look', label: 'Shop name', start: 'CozyForgeCA', max: 60, shopOnly: true },
  accent: color('Buttons and links', '#8f4a12'),
  background: color('Page', '#f6f5f2'),
  surface: color('Boxes', '#ffffff'),
  ink: color('Text', '#1c1b1a'),
  stage: color('Behind the design', '#14110d'),
  footer: { type: 'text', group: 'look', label: 'Line at the bottom of each page', start: '', max: 300, shopOnly: true, optional: true },
} as const satisfies Record<string, Field>;
