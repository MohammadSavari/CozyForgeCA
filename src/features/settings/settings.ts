import type { Group, Value } from './field-types.ts';
import { fieldOf, FIELDS, KEYS, type Key, type Settings } from './fields.ts';

// Checks values and decides which one applies.
//
// A value is looked up in three places, the most specific first: the order, the product type,
// the shop. Each of them holds only what was changed. No Next.js here, so it can be tested.

// The settings that decide about time and approval. A copy is kept with every sent version.
const RULE_GROUPS: Group[] = ['approval', 'time', 'end', 'comments', 'customer', 'access'];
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
