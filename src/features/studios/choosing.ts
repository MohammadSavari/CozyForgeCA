// What a visitor picks on the examples page. No Next.js here, so it can be tested.

// Takes one of each kind of lamp in turn, so that the first few are not all alike.
export function mixed<T extends { studio: string }>(examples: T[]): T[] {
  const kinds = [...new Set(examples.map(e => e.studio))].map(k => examples.filter(e => e.studio === k));
  return Array.from({ length: Math.max(0, ...kinds.map(k => k.length)) }, (_, i) => kinds.flatMap(k => k.slice(i, i + 1))).flat();
}

// The font of the lamp first, then others: five in all. Only Amiri can write Persian and Arabic.
export const fontsFor = (own: string, words: string, others: string[]) =>
  (/[\u0600-\u06ff]/.test(words) ? ['Amiri'] : [own, ...others.filter(f => f !== own)].slice(0, 5));

// The text for the order. What readWishes (orders/personalization.ts) understands fills in the design page by itself.
export function orderText(style: string, asks: string[], words: string, font: string | null, changes: [string, string][]): string {
  const [first, ...rest] = asks;
  return [`Style: ${style}`, `${first}: ${words.trim()}`, ...rest.map(a => `${a}: `), ...(font ? [`Font: ${font}`] : []), ...changes.map(([k, v]) => `${k}: ${v}`)].join('\n');
}
