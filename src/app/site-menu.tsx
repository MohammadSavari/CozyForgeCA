'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

// Not beside a customer's design: that customer may come from Etsy. The owner's pages have their own menu.
const WITHOUT = ['/design', '/admin'];
const within = (here: string, page: string) => here === page || here.startsWith(`${page}/`);

export function SiteMenu({ links, label }: { links: [string, string][]; label: string }) {
  const here = usePathname();
  if (WITHOUT.some(page => within(here, page))) return null;
  return <nav className="public-links" aria-label={label}>{links.map(([to, name]) => <Link key={to} href={to} aria-current={within(here, to) ? 'page' : undefined}>{name}</Link>)}</nav>;
}
