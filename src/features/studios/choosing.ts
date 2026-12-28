// What a visitor picks on the examples page. No Next.js here, so it can be tested.

// Takes one of each kind of lamp in turn, so that the first few are not all alike. Or one of each occasion.
export function mixed<T extends { studio: string }>(examples: T[], by: (e: T) => string = e => e.studio): T[] {
  const kinds = [...new Set(examples.map(by))].map(k => examples.filter(e => by(e) === k));
  return Array.from({ length: Math.max(0, ...kinds.map(k => k.length)) }, (_, i) => kinds.flatMap(k => k.slice(i, i + 1))).flat();
}

// The font of the lamp first, then others: five in all. Only Amiri can write Persian and Arabic.
export const fontsFor = (own: string, words: string, others: string[]) =>
  (/[\u0600-\u06ff]/.test(words) ? ['Amiri'] : [own, ...others.filter(f => f !== own)].slice(0, 5));

// The order line for the smaller words under the first ones. Lamps without it in "asks" have one line.
export const SECOND = 'Second line';

// The text for the order. What readWishes (orders/personalization.ts) understands fills in the design page by itself.
export function orderText(style: string, asks: string[], words: string, second: string, font: string | null, changes: [string, string][]): string {
  const [first, ...rest] = asks;
  return [`Style: ${style}`, `${first}: ${words.trim()}`, ...rest.map(a => `${a}: ${a === SECOND ? second.trim() : ''}`), ...(font ? [`Font: ${font}`] : []), ...changes.map(([k, v]) => `${k}: ${v}`)].join('\n');
}
