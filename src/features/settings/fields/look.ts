import { color, type Field } from '../field-types.ts';

// How the shop and its lamps look.
export const lookFields = {
  glow: { type: 'color', group: 'light', label: 'Colour of the light', start: '#ffecd1', hint: 'The colour of the LEDs in every picture, also of lamps made before. Starts as warm white. A design can have its own light, chosen on its design page.' },

  shopName: { type: 'text', group: 'look', label: 'Shop name', start: 'CozyForgeCA', max: 60, shopOnly: true },
  action: color('Main button', '#ffbe5c', 'Only the most important button on a page has this colour, so that it is found at once.'),
  accent: color('Links and what is chosen', '#3d4f9f'),
  background: color('Page', '#faf7f1'),
  surface: color('Boxes', '#ffffff'),
  ink: color('Text', '#242840'),
  stage: color('Behind the lamps', '#1c2340', 'Dark, so that the lamp seems to shine. A dark blue makes warm light look warmer than black does.'),
  footer: { type: 'text', group: 'look', label: 'Line at the bottom of each page', start: '', max: 300, shopOnly: true, optional: true },
} as const satisfies Record<string, Field>;
