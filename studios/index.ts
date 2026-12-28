// The design pages. To add one, see README.md in this folder.

export interface Studio {
  slug: string; // used in addresses and saved with each design: never change it later
  title: string;
  page: string; // the page to show, inside this folder
  // Starting values that each lamp type can set. The page receives them as { key: value }.
  options: { key: string; label: string; hint?: string }[];
}

const SHEET = [
  { key: 'shape', label: 'Shape', hint: 'panel or disc' },
  { key: 'pw', label: 'Sheet width (mm)' },
  { key: 'ph', label: 'Sheet height (mm)' },
  { key: 'diam', label: 'Disc diameter (mm)' },
  { key: 'tabw', label: 'Tab width (mm)', hint: 'As wide as the slot of your stand' },
  { key: 'tabh', label: 'Tab depth (mm)' },
  { key: 'pfont', label: 'Font' },
];

export const STUDIOS: Studio[] = [
  { slug: 'map', title: 'Street map', page: 'map-sky/index.html?art=map', options: SHEET },
  { slug: 'sky', title: 'Night sky', page: 'map-sky/index.html?art=sky', options: SHEET },
  {
    slug: 'name-lamp', title: 'Cloud night lamp', page: 'name-lamp/index.html', options: [
      { key: 'font', label: 'Font' },
      { key: 'width', label: 'Cloud width (mm)' },
      { key: 'tabw', label: 'Tab width (mm)', hint: 'As wide as the slot of your stand' },
      { key: 'tabh', label: 'Tab depth (mm)' },
    ],
  },
];
