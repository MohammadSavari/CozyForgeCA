import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import type { ReactNode } from 'react';
import { db } from '@/lib/db';
import { shopSettings } from '@/lib/orders';
import { shop } from '@/lib/session';
import './globals.css';

export async function generateMetadata(): Promise<Metadata> {
  const name = await shop().then(s => s.shopName, () => 'CozyForgeCA');
  return { title: { default: name, template: `%s · ${name}` }, robots: { index: false, follow: false } };
}

export const viewport: Viewport = { colorScheme: 'light' };

export default async function RootLayout({ children }: { children: ReactNode }) {
  await connection(); // render per request: the script nonce in proxy.ts is never reused
  // If the database is down, the page itself shows the error.
  const s = await shop().catch(() => null);
  const logo = await shopSettings(db()).then(d => typeof d._logo === 'string', () => false);
  return (
    <html lang="en-CA">
      {/* eslint-disable-next-line @next/next/no-css-tags -- made from the settings */}
      <head><link rel="stylesheet" href="/look.css" /></head>
      <body>
        <a className="skip" href="#content">Skip to content</a>
        <header className="site-header">
          <Link href="/">
            {/* eslint-disable-next-line @next/next/no-img-element -- from this site, any size */}
            {logo ? <img src="/logo" alt={s?.shopName ?? ''} /> : s?.shopName ?? 'CozyForgeCA'}
          </Link>
        </header>
        <main id="content" tabIndex={-1}>{children}</main>
        {s?.footer && <footer><p>{s.footer}</p></footer>}
      </body>
    </html>
  );
}
