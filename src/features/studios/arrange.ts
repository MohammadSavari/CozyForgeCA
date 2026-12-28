// The order the owner gave the templates. No Next.js here, so it can be tested.

export interface Arranged { order: string[]; hidden: string[] }

const texts = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
export function readArranged(stored: unknown): Arranged {
  const s = (stored && typeof stored === 'object' ? stored : {}) as Partial<Record<keyof Arranged, unknown>>;
  return { order: texts(s.order), hidden: texts(s.hidden) };
}

// The chosen order. Templates that came with an update after it was saved are at the end.
export function arrange<T extends { slug: string }>(all: T[], { order }: Arranged): T[] {
  const place = new Map(order.map((slug, i) => [slug, i]));
  return [...all].sort((a, b) => (place.get(a.slug) ?? order.length) - (place.get(b.slug) ?? order.length));
}

// Keeps only what exists, once.
export function checkArranged(all: { slug: string }[], order: string[], hidden: string[]): Arranged {
  const known = new Set(all.map(e => e.slug));
  const keep = (list: string[]) => [...new Set(list)].filter(slug => known.has(slug));
  return { order: keep(order), hidden: keep(hidden) };
}
