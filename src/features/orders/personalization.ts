// Finds "Label: value" lines in what the customer wrote, to fill in a design page.
// Only a help: the owner always sees the original text next to the design.

export interface Wishes { name?: string; place?: string; date?: string; time?: string; message?: string; second?: string; font?: string; style?: string }

const LABELS: [keyof Wishes, RegExp][] = [
  ['second', /^(second (line|text|message)|line 2|subtitle)$/],
  ['message', /^((first |your |custom )?(message|text|quote|engraving)|line 1|title)$/],
  ['name', /^((the |full |first |child'?s? |pet'?s? |player )*names?( on (the )?lamp)?|names?\/initials|initials)$/],
  ['place', /^(place|location|city|address|coordinates|where|map (place|location)|google maps( link)?)$/],
  ['date', /^((special |wedding |event )?date|day|when)$/],
  ['time', /^(time|hour)$/],
  ['font', /^font( style)?$/],
  ['style', /^((lamp )?style|example|template)$/], // the title of an example lamp
];

export function readWishes(text: string): Wishes {
  const found: Wishes = {};
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*(?:[-*•]|\d+[.)])?\s*([^:=]{2,40}?)\s*[:=]\s*(\S.*?)\s*$/.exec(line);
    if (!m) continue;
    const label = m[1]!.toLowerCase().replaceAll('’', "'").replace(/\(.*?\)/g, '').replace(/\s+/g, ' ').trim();
    for (const [key, pattern] of LABELS) {
      if (pattern.test(label)) {
        found[key] ??= m[2]!;
        break;
      }
    }
  }
  if (found.date) {
    // A time in the same line: "12 June 2024, 9:30 pm"
    const t = /\b(\d{1,2})[:.](\d\d)\s*([ap]\.?m\.?)?/i.exec(found.date);
    if (t && !found.time) found.time = t[0];
    const date = readDate(found.date);
    if (date) found.date = date;
    else delete found.date;
  }
  if (found.time) {
    const time = readTime(found.time);
    if (time) found.time = time;
    else delete found.time;
  }
  return found;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

// Only dates that can be read in one way. "03/04/2024" is left to the owner.
export function readDate(text: string): string | null {
  const t = text.toLowerCase();
  let y, m, d;
  let x = /\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/.exec(t);
  if (x) [y, m, d] = [+x[1]!, +x[2]!, +x[3]!];
  else if ((x = /\b(\d{1,2})(?:st|nd|rd|th)?\s*(?:of\s+)?([a-z]{3,9})\.?,?\s+(\d{4})\b/.exec(t))) [y, m, d] = [+x[3]!, MONTHS.indexOf(x[2]!.slice(0, 3)) + 1, +x[1]!];
  else if ((x = /\b([a-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/.exec(t))) [y, m, d] = [+x[3]!, MONTHS.indexOf(x[1]!.slice(0, 3)) + 1, +x[2]!];
  else if ((x = /\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})\b/.exec(t))) {
    const [a, b] = [+x[1]!, +x[2]!];
    if (a <= 12 && b <= 12 && a !== b) return null;
    [y, m, d] = a > 12 ? [+x[3]!, b, a] : [+x[3]!, a, b];
  } else return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  return m >= 1 && date.getUTCMonth() === m - 1 && date.getUTCDate() === d
    ? `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` : null;
}

export function readTime(text: string): string | null {
  const x = /\b(\d{1,2})(?:[:.](\d\d))?\s*([ap])?\.?(?:m\b)?/i.exec(text);
  if (!x || (!x[2] && !x[3])) return null;
  let h = +x[1]!;
  const min = +(x[2] ?? 0);
  if (x[3]) {
    if (h < 1 || h > 12) return null;
    h = (h % 12) + (x[3].toLowerCase() === 'p' ? 12 : 0);
  }
  return h < 24 && min < 60 ? `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}` : null;
}
