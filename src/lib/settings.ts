// Every adjustable setting, defined once: its starting value, its limits and its label.
// The settings pages are built from this list, so a new entry here is all a new setting needs.
//
// A value is looked up in three places, the most specific first: the order, the product type,
// the shop. Each of them holds only what was changed. No Next.js here, so it can be tested.

export type Value = string | number | boolean | string[];
export type Changes = Record<string, Value>;

interface Base<T extends Value> {
  group: Group;
  label: string;
  hint?: string;
  start: T;
  shopOnly?: boolean; // the same for every product and order
}
type Field =
  | (Base<number> & { type: 'duration'; min: number; max: number }) // in minutes
  | (Base<number> & { type: 'number'; min: number; max: number })
  | (Base<string> & { type: 'choice'; options: Record<string, string> })
  | (Base<boolean> & { type: 'switch' })
  | (Base<string> & { type: 'text' | 'long'; max: number; needs?: string[]; optional?: boolean })
  | (Base<string> & { type: 'color' | 'time' | 'zone' })
  | (Base<string[]> & { type: 'lines'; max: number });
export type AnyField = Field;

export const GROUPS = {
  time: 'Time limit',
  end: 'When the time runs out',
  comments: 'Comments and changes',
  customer: 'What the customer may do',
  access: 'Access',
  light: 'Light of the lamp',
  look: 'Look',
  page: 'Texts on the customer page',
  states: 'Texts for each state',
  message: 'Message to copy',
  list: 'Order list',
} as const;
export type Group = keyof typeof GROUPS;

const DAY = 24 * 60;
const YEAR = 365 * DAY;
const duration = (group: Group, label: string, start: number, hint?: string) =>
  ({ type: 'duration', group, label, start, hint, min: 1, max: YEAR }) as const;
const choice = <K extends string>(group: Group, label: string, options: Record<K, string>, start: NoInfer<K>, hint?: string) =>
  ({ type: 'choice', group, label, options, start: start as K, hint }) as const;
const onOff = (group: Group, label: string, start: boolean, hint?: string) =>
  ({ type: 'switch', group, label, start, hint }) as const;
const words = (group: Group, label: string, start: string, hint?: string) =>
  ({ type: 'text', group, label, start, hint, max: 300 }) as const;
const long = (group: Group, label: string, start: string, hint?: string, needs?: string[]) =>
  ({ type: 'long', group, label, start, hint, max: 4000, needs }) as const;
const color = (label: string, start: string, hint?: string) =>
  ({ type: 'color', group: 'look', label, start, hint, shopOnly: true }) as const;

export const FIELDS = {
  limit: duration('time', 'How long the customer has', DAY),
  startsAt: choice('time', 'The time starts', { sent: 'when I send the design', opened: 'when the customer first opens it' }, 'sent'),
  skipWeekends: onOff('time', 'Weekends do not count', false),
  quiet: onOff('time', 'Never end during quiet hours', false, 'A deadline in the quiet hours moves to their end.'),
  quietFrom: { type: 'time', group: 'time', label: 'Quiet hours start', start: '22:00' },
  quietTo: { type: 'time', group: 'time', label: 'Quiet hours end', start: '08:00' },
  zone: { type: 'zone', group: 'time', label: 'Shop time zone', start: 'America/Toronto', shopOnly: true, hint: 'Used for weekends, quiet hours and the times you see.' },

  atEnd: choice('end', 'When the time is up', { approve: 'approve the design automatically', flag: 'only tell me, and I decide' }, 'approve'),
  unopened: choice('end', 'If the customer never opened the page', { approve: 'do the same', flag: 'only tell me, and I decide', wait: 'wait, and start the time when they open it' }, 'approve'),

  commentPauses: onOff('comments', 'A comment pauses the time until I answer', false),
  changeEffect: choice('comments', 'Asking for a change', { stop: 'stops the time until I send a new version', pause: 'pauses the time; they can still approve', run: 'does not stop the time' }, 'stop'),
  nextVersion: choice('comments', 'A new version gets', { full: 'the full time again', own: 'a time of its own (below)', left: 'the time that was left' }, 'full', 'The time that was left is never less than an hour.'),
  nextLimit: duration('comments', 'Time for a new version', DAY, 'Used only when a new version has a time of its own.'),
  changesMax: { type: 'number', group: 'comments', label: 'Change requests included', start: 0, min: 0, max: 100, hint: '0 = no limit' },
  changesAfter: choice('comments', 'After the last included change', { block: 'they can only comment or approve', flag: 'they can still ask, and I see it is an extra one' }, 'flag'),

  mayExtend: onOff('customer', 'May ask once for more time', false),
  extendBy: duration('customer', 'How much more time', DAY),
  mayUndo: onOff('customer', 'May undo an approval', false, 'Never after you have set a step such as "Engraved".'),
  undoFor: duration('customer', 'How long they can undo it', 60),
  checklist: { type: 'lines', group: 'customer', label: 'To tick before approving, one per line', start: ['I checked the spelling, names and dates.'], max: 10 },
  showOld: onOff('customer', 'Can see earlier versions', true),
  lateComments: onOff('customer', 'Can comment after approval', true),

  codeDays: { type: 'number', group: 'access', label: 'Days the code works after approval', start: 90, min: 0, max: 3650, hint: '0 = always' },
  sessionDays: { type: 'number', group: 'access', label: 'Days a customer stays signed in', start: 30, min: 1, max: 365, shopOnly: true },

  glow: { type: 'color', group: 'light', label: 'Colour of the light', start: '#ffcf94', hint: 'The colour of the LEDs in the picture the customer sees. Starts as warm white. You can still change it for each design.' },

  shopName: { type: 'text', group: 'look', label: 'Shop name', start: 'CozyForgeCA', max: 60, shopOnly: true },
  accent: color('Buttons and links', '#8f4a12'),
  background: color('Page', '#f6f5f2'),
  surface: color('Boxes', '#ffffff'),
  ink: color('Text', '#1c1b1a'),
  stage: color('Behind the design', '#14110d'),
  footer: { type: 'text', group: 'look', label: 'Line at the bottom of each page', start: '', max: 300, shopOnly: true, optional: true },

  enterTitle: { ...words('page', 'Sign-in: heading', 'See your design'), shopOnly: true },
  enterText: { ...words('page', 'Sign-in: explanation', 'Enter the code from our message.'), shopOnly: true },
  enterButton: { ...words('page', 'Sign-in: button', 'Open my design'), shopOnly: true },
  wrongCode: { ...words('page', 'Sign-in: wrong code', 'That code does not work. Check it, or ask us for a new one.'), shopOnly: true },
  trackLook: words('page', 'Progress: first step', 'Your design'),
  trackAnswer: words('page', 'Progress: second step', 'Your answer'),
  trackMake: words('page', 'Progress: third step', 'We engrave your lamp'),
  howTitle: { ...words('page', 'Sign-in: heading above the three steps', 'How it works'), shopOnly: true },
  howLook: { ...words('page', 'Sign-in: first step', 'See your lamp lit up, and check the names, dates and places.'), shopOnly: true },
  howAnswer: { ...words('page', 'Sign-in: second step', 'Approve it, or tell us what to change.'), shopOnly: true },
  howMake: { ...words('page', 'Sign-in: third step', 'The laser engraves the approved design into clear acrylic.'), shopOnly: true },
  lightSwitch: words('page', 'Switch that turns the lamp in the picture on and off', 'Light'),
  answerLink: words('page', 'Button that goes down to the answer', 'Give my answer'),
  approveTitle: words('page', 'Heading above the approve button', 'Happy with it?'),
  changeTitle: words('page', 'Heading above the comment box', 'Want something different?'),
  showExamples: { ...onOff('page', 'Show example lamps to visitors', true, 'A link on the sign-in page, and the page /examples.'), shopOnly: true },
  examplesTitle: { ...words('page', 'Examples: heading', 'Made for one person at a time'), shopOnly: true },
  examplesText: { ...long('page', 'Examples: explanation', 'A place, a night sky or a name, engraved in clear acrylic and lit from below. These are examples: every lamp is drawn for the person who gets it.'), shopOnly: true },
  examplesLink: { ...words('page', 'Examples: link on the sign-in page', 'See example lamps'), shopOnly: true },
  title: words('page', 'Heading', 'Your design, {name}'),
  intro: long('page', 'Explanation', 'Please check everything carefully. It will be engraved exactly as shown.'),
  sizeLabel: words('page', 'Size', 'Size: {size}'),
  cardLabel: words('page', 'Name of the bank card in the size drawing', 'bank card'),
  textsLabel: words('page', 'Heading above the engraved texts', 'Texts on the lamp'),
  approveButton: words('page', 'Approve button', 'Approve this design'),
  changeButton: words('page', 'Change button', 'Ask for a change'),
  commentButton: words('page', 'Comment button', 'Send comment only'),
  commentLabel: words('page', 'Comment box', 'What would you like to change or ask?'),
  changeIdeas: { type: 'lines', group: 'page', label: 'Ideas above the comment box, one per line', start: ['Spelling', 'Another font', 'Larger text', 'Another place or date'], max: 8, hint: 'One tap puts the idea in the comment box. Leave empty for none.' },
  commentsTitle: words('page', 'Heading above the comments', 'Comments'),
  versionsTitle: words('page', 'Heading above earlier versions', 'Earlier versions'),
  extendButton: words('page', 'More time button', 'I need more time (+{extra})'),
  undoButton: words('page', 'Undo button', 'Undo my approval'),
  signOut: words('page', 'Sign-out button', 'Sign out'),

  waitingApprove: long('states', 'Waiting, will be approved automatically', 'Please answer by {deadline}. Without an answer, the design is approved automatically at that time.', undefined, ['{deadline}']),
  waitingFlag: long('states', 'Waiting, no automatic approval', 'Please answer by {deadline}.'),
  waitingPaused: long('states', 'Waiting, time paused', 'The time is paused. We will answer you here.'),
  changesText: long('states', 'Change requested', 'Thank you. We are working on your change and will send you a new version.'),
  expiredText: long('states', 'Time is up, not approved', 'The time to answer has passed, but you can still approve or ask for a change.'),
  approvedText: long('states', 'Approved by the customer', 'Thank you! You approved this design on {decided}.'),
  approvedAutoText: long('states', 'Approved automatically', 'This design was approved automatically on {decided}, because the time to answer had passed.'),
  approvedOwnerText: long('states', 'Approved by the shop', 'This design was approved on {decided}.'),
  nothingYet: long('states', 'No design sent yet', 'Your design is not ready yet. Please come back later.'),

  message: long('message', 'First version', 'Hi {name},\n\nYour design is ready! Please have a look and approve it, or tell us what to change:\n{link}\n\nYour code: {code}\n\n{terms}\n\nYou can also simply reply to this message.\n\n{shop}',
    '{terms} says what happens and when, from your settings.', ['{code}', '{terms}']),
  messageNext: long('message', 'New version', 'Hi {name},\n\nWe changed your design. Please have a look at version {version}:\n{link}\n\nYour code: {code}\n\n{terms}\n\nYou can also simply reply to this message.\n\n{shop}', undefined, ['{code}', '{terms}']),
  termsApprove: long('message', '{terms} with automatic approval', 'Please answer by {deadline}. Without an answer, the design is approved automatically at that time and we start engraving.', undefined, ['{deadline}']),
  termsOpened: long('message', '{terms} when the time starts on opening', 'You have {limit} from when you open the page. After that, the design is approved automatically and we start engraving.', undefined, ['{limit}']),
  termsFlag: long('message', '{terms} without automatic approval', 'Please answer within {limit}, so that we can start engraving.'),

  nameDesign: { type: 'text', group: 'list', label: 'No design sent yet', start: 'To design #8a6d00', max: 60, shopOnly: true, hint: 'A name, and a colour such as #1b64be if you like.' },
  nameWaiting: { type: 'text', group: 'list', label: 'Waiting for the customer', start: 'Waiting #1b64be', max: 60, shopOnly: true },
  nameChanges: { type: 'text', group: 'list', label: 'Change requested', start: 'Change requested #b3261e', max: 60, shopOnly: true },
  nameExpired: { type: 'text', group: 'list', label: 'Time is up, you decide', start: 'Your decision #b3261e', max: 60, shopOnly: true },
  nameApproved: { type: 'text', group: 'list', label: 'Approved', start: 'Approved #006c10', max: 60, shopOnly: true },
  steps: { type: 'lines', group: 'list', label: 'Your steps after approval, one per line', start: ['Engraved #6b3fa0', 'Packed #6b3fa0', 'Shipped #666666'], max: 12, shopOnly: true, hint: 'A name, and a colour if you like.' },
} as const satisfies Record<string, Field>;

export type Key = keyof typeof FIELDS;
export type Settings = { [K in Key]: (typeof FIELDS)[K] extends { type: 'choice'; options: infer O } ? keyof O
  : (typeof FIELDS)[K]['start'] extends number ? number
  : (typeof FIELDS)[K]['start'] extends boolean ? boolean
  : (typeof FIELDS)[K]['start'] extends string ? string : string[] };
export const KEYS = Object.keys(FIELDS) as Key[];
export const fieldOf = (key: Key): Field => FIELDS[key];

// The settings that decide about time and approval. A copy is kept with every sent version.
const RULE_GROUPS: Group[] = ['time', 'end', 'comments', 'customer', 'access'];
export const RULE_KEYS = KEYS.filter(k => RULE_GROUPS.includes(FIELDS[k].group));

export const validZone = (zone: string) => {
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone });
    return zone.length > 0;
  } catch {
    return false;
  }
};

// The value if it is allowed, otherwise what is wrong with it.
export function check(key: Key, value: unknown): { value: Value } | { problem: string } {
  const f = fieldOf(key);
  const no = (problem: string) => ({ problem: `${f.label}: ${problem}` });
  switch (f.type) {
    case 'duration':
    case 'number':
      if (typeof value !== 'number' || !Number.isInteger(value)) return no('enter a whole number.');
      if (value < f.min || value > f.max) return no(f.type === 'number' ? `must be from ${f.min} to ${f.max}.` : 'must be from 1 minute to 365 days.');
      return { value };
    case 'choice':
      return typeof value === 'string' && Object.hasOwn(f.options, value) ? { value } : no('choose one of the options.');
    case 'switch':
      return typeof value === 'boolean' ? { value } : no('must be on or off.');
    case 'color':
      return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? { value: value.toLowerCase() } : no('must be a colour such as #1b64be.');
    case 'time':
      return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? { value } : no('must be a time such as 22:00.');
    case 'zone':
      return typeof value === 'string' && validZone(value) ? { value } : no('must be a time zone such as America/Toronto.');
    case 'lines': {
      if (!Array.isArray(value) || value.some(v => typeof v !== 'string')) return no('must be lines of text.');
      const lines = (value as string[]).map(v => v.trim()).filter(Boolean);
      if (lines.length > f.max) return no(`at most ${f.max} lines.`);
      if (lines.some(l => l.length > 300)) return no('a line is too long.');
      return { value: lines };
    }
    default: {
      if (typeof value !== 'string') return no('must be text.');
      const text = value.replaceAll('\r\n', '\n').trim();
      if (!text && !f.optional) return no('must not be empty.');
      if (text.length > f.max) return no(`at most ${f.max} characters.`);
      return { value: text };
    }
  }
}

// Stored values that are no longer valid, for example after an update, are ignored.
export function clean(stored: unknown): Partial<Settings> {
  const out: Record<string, Value> = {};
  if (stored && typeof stored === 'object') {
    for (const key of KEYS) {
      if (!Object.hasOwn(stored, key)) continue;
      const result = check(key, (stored as Record<string, unknown>)[key]);
      if ('value' in result) out[key] = result.value;
    }
  }
  return out as Partial<Settings>;
}

const STARTS = Object.fromEntries(KEYS.map(k => [k, FIELDS[k].start])) as unknown as Settings;

// Shop, then product, then order: later ones win.
export function resolve(shop: unknown, ...levels: unknown[]): Settings {
  const all = { ...STARTS, ...clean(shop) } as Record<string, unknown>;
  for (const level of levels) {
    for (const [key, value] of Object.entries(clean(level))) {
      if (!('shopOnly' in FIELDS[key as Key])) all[key] = value;
    }
  }
  return all as Settings;
}

const UNITS = { days: DAY, hours: 60, minutes: 1 } as const;
export type Unit = keyof typeof UNITS;
export function split(minutes: number): { amount: number; unit: Unit } {
  const unit = (Object.keys(UNITS) as Unit[]).find(u => minutes % UNITS[u] === 0) ?? 'minutes';
  return { amount: minutes / UNITS[unit], unit };
}
export function durationText(minutes: number): string {
  const { amount, unit } = split(minutes);
  return `${amount} ${amount === 1 ? unit.slice(0, -1) : unit}`;
}

// Reads a submitted settings form. A setting is named "key"; "use:key" lists those that are
// set here, and all others go back to the default.
export function readForm(form: FormData, level: 'shop' | 'product' | 'order', groups?: Group[]):
  { changes: Changes; problems: string[]; warnings: string[] } {
  const changes: Changes = {};
  const problems: string[] = [];
  const warnings: string[] = [];
  const own = new Set(form.getAll('own'));
  for (const key of KEYS) {
    const f = fieldOf(key);
    if (groups && !groups.includes(f.group)) continue;
    if ((level !== 'shop' && f.shopOnly) || !own.has(key)) continue;
    const raw = form.get(key);
    const text = typeof raw === 'string' ? raw : '';
    let value: unknown = text;
    if (f.type === 'switch') value = text === 'on';
    if (f.type === 'number') value = text.trim() === '' ? NaN : Number(text);
    if (f.type === 'duration') {
      const unit = String(form.get(`${key}:unit`));
      // Half an hour or a day and a half is fine, as long as it comes to whole minutes.
      value = text.trim() === '' || !Object.hasOwn(UNITS, unit) ? NaN : Math.round(Number(text) * UNITS[unit as Unit] * 1000) / 1000;
    }
    if (f.type === 'lines') value = text.split('\n');
    const result = check(key, value);
    if ('problem' in result) {
      problems.push(result.problem);
      continue;
    }
    changes[key] = result.value;
    if ('needs' in f) {
      const missing = f.needs?.filter(n => !String(result.value).includes(n)) ?? [];
      if (missing.length) warnings.push(`"${f.label}" does not contain ${missing.join(' and ')}, so customers may not know the deadline, the code or the automatic approval.`);
    }
  }
  return { changes, problems, warnings };
}

// Puts values into a text: "Hi {name}". Unknown words in braces stay as they are.
export const fill = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (all, key: string) => (Object.hasOwn(values, key) ? String(values[key]) : all));

// "Packed #6b3fa0" -> a name and a colour.
export function nameAndColor(line: string): { name: string; color: string } {
  const m = /^(.*?)\s*(#[0-9a-f]{6})?$/i.exec(line.trim());
  return { name: m?.[1] || line, color: m?.[2] ?? '#666666' };
}
