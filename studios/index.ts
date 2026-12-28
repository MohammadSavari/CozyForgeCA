// The design pages. To add one, see README.md in this folder.

export interface Studio {
  slug: string; // used in addresses and saved with each design: never change it later
  title: string;
  page: string; // the page to show, inside this folder
  asks: string[]; // what an order needs, the engraved words first. orders/personalization.ts must know these labels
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
  { slug: 'map', title: 'Street map', page: 'map-sky/index.html?art=map', asks: ['Message', 'Second line', 'Place'], options: SHEET },
  { slug: 'sky', title: 'Night sky', page: 'map-sky/index.html?art=sky', asks: ['Message', 'Second line', 'Place', 'Date', 'Time'], options: SHEET },
  {
    slug: 'name-lamp', title: 'Cloud night lamp', page: 'name-lamp/index.html', asks: ['Name'], options: [
      { key: 'font', label: 'Font' },
      { key: 'width', label: 'Cloud width (mm)' },
      { key: 'tabw', label: 'Tab width (mm)', hint: 'As wide as the slot of your stand' },
      { key: 'tabh', label: 'Tab depth (mm)' },
    ],
  },
];

// Who or what a lamp is for. Visitors know this before they know which kind of lamp they want. Each example has one.
export const MOMENTS = [
  { slug: 'love', title: 'Someone I love' },
  { slug: 'child', title: 'A child' },
  { slug: 'home', title: 'A home or a city' },
  { slug: 'apart', title: 'Someone far away' },
];

// How each font feels: easier to choose by than its name.
export const FEEL: Record<string, string> = {
  'Great Vibes': 'Romantic', Allura: 'Tender', Parisienne: 'Graceful', Courgette: 'Warm', 'Kaushan Script': 'Lively', Pacifico: 'Playful', Lobster: 'Bold', 'Amatic SC': 'Handwritten',
  'Crimson Text': 'Timeless', 'Gentium Book Plus': 'Bookish', Amiri: 'Elegant', Lato: 'Clear', Poppins: 'Modern', Philosopher: 'Calm',
};
// Offered to visitors, after the font of the lamp they like. All are very different.
export const FIRST_FONTS = ['Great Vibes', 'Pacifico', 'Crimson Text', 'Poppins', 'Kaushan Script'];
