'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

export function NavLinks({ links }: { links: [string, string][] }) {
  const here = usePathname();
  const active = links.map(l => l[0]).filter(l => here === l || here.startsWith(`${l}/`)).sort((a, b) => b.length - a.length)[0];
  return <div className="tabs">{links.map(([to, name]) => <Link key={to} href={to} aria-current={to === active ? 'page' : undefined}>{name}</Link>)}</div>;
}
