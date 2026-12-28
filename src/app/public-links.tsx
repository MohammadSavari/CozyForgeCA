import Link from 'next/link';
import { isOpen, shop } from '@/features/settings/shop';
import { STUDIOS } from '@/features/studios/studios';

// The design pages that visitors may try.
export async function openStudios() {
  const open = await Promise.all(STUDIOS.map(s => isOpen(s.slug)));
  return STUDIOS.filter((_, i) => open[i]);
}

// Ways to the pages that are switched on. Not for the page with a customer's design: that customer may come from Etsy.
export async function PublicLinks({ here }: { here?: 'shop' | 'try' | 'examples' }) {
  const s = await shop();
  const links = [
    here !== 'shop' && await isOpen('shop') && ['/shop', s.shopTitle],
    here !== 'try' && (await openStudios()).length > 0 && ['/try', s.tryTitle],
    here && here !== 'examples' && s.showExamples && ['/examples', s.examplesLink],
  ].filter((l): l is string[] => Array.isArray(l));
  return links.length > 0 && <nav className="row public-links" aria-label={s.shopName}>{links.map(([to, name]) => <Link key={to} className="button" href={to!}>{name}</Link>)}</nav>;
}
