import { Refused } from '../../core/refused.ts';

// Reads what a stranger sends with an order. No Next.js here, so it can be tested.

export const OPTIONAL = ['Second line', 'Time']; // of what a design page asks

export interface Drawn { studio: string; state: Record<string, unknown> }

// Only plain data of a reasonable size. The design page puts it into its form again, on the owner's screen.
function plain(v: unknown, depth: number): boolean {
  if (v === null || typeof v === 'boolean') return true;
  if (typeof v === 'number') return Number.isFinite(v);
  if (typeof v === 'string') return v.length <= 8000;
  if (typeof v !== 'object' || depth === 0) return false;
  if (Array.isArray(v)) return v.length <= 20 && v.every(x => plain(x, depth - 1));
  const all = Object.entries(v);
  return all.length <= 200 && all.every(([k, x]) => /^[A-Za-z][\w:-]{0,40}$/.test(k) && plain(x, depth - 1));
}

export function readDrawn(text: string, studio: string | null): Drawn | null {
  if (!text) return null;
  let state: unknown;
  try {
    state = text.length <= 30_000 ? JSON.parse(text) : null;
  } catch { /* the same answer as for any other damage */ }
  if (!studio || !state || typeof state !== 'object' || Array.isArray(state) || !plain(state, 4)) throw new Refused('Your design could not be read. Please open it again, or order without it.');
  return { studio, state: state as Record<string, unknown> };
}

export const readEmail = (text: string) => {
  const email = text.trim();
  if (email.length > 200 || !/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(email)) throw new Refused('Enter an email address that we can answer to.');
  return email;
};

// One line for each answer, as the design pages read them.
export function answersText(answers: [label: string, value: string][], more: string, drawn: boolean): string {
  const lines = answers.map(([k, v]) => [k, v.replace(/\s+/g, ' ').trim()] as const).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`);
  return [...(drawn ? ['The buyer designed this lamp on the website.'] : []), ...lines, more.trim()].filter(Boolean).join('\n');
}
