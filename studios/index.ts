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

// Who a lamp is for, then the moment. Visitors know both before they know which kind of lamp they want. Each example has one occasion.
// At most five of each, so that nobody has to read a long list: see "Few choices first" in README.md. "cue" helps to remember something of their own to put on the lamp.
export interface Occasion { slug: string; title: string; cue: string }
export const MOMENTS: { slug: string; title: string; occasions: Occasion[] }[] = [
  { slug: 'love', title: 'Someone I love', occasions: [
    { slug: 'met', title: 'How we met', cue: 'Where were you standing when you first said hello?' },
    { slug: 'engaged', title: 'We said yes', cue: 'The place of the question, or the sky above it.' },
    { slug: 'wedding', title: 'A wedding', cue: 'The place, the date, and a word from your vows.' },
    { slug: 'anniversary', title: 'An anniversary', cue: 'Think of one ordinary day together that you would live again.' },
    { slug: 'because', title: 'Just because', cue: 'What do you two say to each other that nobody else would understand?' },
  ] },
  { slug: 'child', title: 'A child of any age', occasions: [
    { slug: 'baby', title: 'A new baby', cue: 'The first name, or the minute the world changed.' },
    { slug: 'bedtime', title: 'Bedtime', cue: 'The name you say when you turn off the big light.' },
    { slug: 'siblings', title: 'Brothers and sisters', cue: 'All the names together, in the order they would choose.' },
    { slug: 'birthday', title: 'A birthday', cue: 'What are they proud of this year?' },
    { slug: 'graduate', title: 'A graduation', cue: 'Name the work they did, not only the diploma.' },
  ] },
  { slug: 'family', title: 'Family, a friend or a pet', occasions: [
    { slug: 'parent', title: 'A mom or dad', cue: 'One small thing they did that you still remember.' },
    { slug: 'grandparent', title: 'Grandparents', cue: 'What do you call them? Which place smells like their kitchen?' },
    { slug: 'friend', title: 'A best friend', cue: 'Where did you two laugh the most?' },
    { slug: 'thanks', title: 'To say thank you', cue: 'What is different because of them?' },
    { slug: 'pet', title: 'A pet', cue: 'The name you really call them, or the walk they love.' },
  ] },
  { slug: 'home', title: 'A home or a city', occasions: [
    { slug: 'newhome', title: 'A new home', cue: 'The street, and who lives there now.' },
    { slug: 'roots', title: 'Where I come from', cue: 'Your first street, in the language you spoke there.' },
    { slug: 'city', title: 'A city I love', cue: 'The corner where the city became yours.' },
    { slug: 'trip', title: 'A trip to remember', cue: 'The one place you still talk about.' },
  ] },
  { slug: 'apart', title: 'Someone I miss', occasions: [
    { slug: 'distance', title: 'Love at a distance', cue: 'Your place, their place, and what you say before you hang up.' },
    { slug: 'abroad', title: 'Family far away', cue: 'The two places that are both home.' },
    { slug: 'leaving', title: 'Someone who is leaving', cue: 'A place here that will always be theirs.' },
    { slug: 'memory', title: 'In loving memory', cue: 'Take your time. A name is enough, or a place they loved.' },
  ] },
];

// How each font feels: easier to choose by than its name.
export const FEEL: Record<string, string> = {
  'Great Vibes': 'Romantic', Allura: 'Tender', Parisienne: 'Graceful', Courgette: 'Warm', 'Kaushan Script': 'Lively', Pacifico: 'Playful', Lobster: 'Bold', 'Amatic SC': 'Handwritten',
  'Crimson Text': 'Timeless', 'Gentium Book Plus': 'Bookish', Amiri: 'Elegant', Lato: 'Clear', Poppins: 'Modern', Philosopher: 'Calm',
};
// Offered to visitors, after the font of the lamp they like. All are very different.
export const FIRST_FONTS = ['Great Vibes', 'Pacifico', 'Crimson Text', 'Poppins', 'Kaushan Script'];
