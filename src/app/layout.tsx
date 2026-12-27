import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import localFont from 'next/font/local';
import type { ReactNode } from 'react';
import { LaserMark } from '@/components/laser';
import { db } from '@/lib/db';
import { shopSettings } from '@/lib/orders';
import { shop } from '@/lib/session';
import './globals.css';

const heading = localFont({ src: '../../fonts/Philosopher-Regular.ttf', variable: '--heading', weight: '400', display: 'swap' });

export async function generateMetadata(): Promise<Metadata> {
  const name = await shop().then(s => s.shopName, () => 'CozyForgeCA');
  return { title: { default: name, template: `%s · ${name}` }, robots: { index: false, follow: false } };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  await connection(); // render per request: the script nonce in proxy.ts is never reused
  // If the database is down, the page itself shows the error.
  const s = await shop().catch(() => null);
  const logo = await shopSettings(db()).then(d => typeof d._logo === 'string', () => false);
  return (
    <html lang="en-CA" className={heading.variable}>
      {/* eslint-disable-next-line @next/next/no-css-tags -- made from the settings */}
      <head><link rel="stylesheet" href="/look.css" /></head>
      <body>
        <a className="skip" href="#content">Skip to content</a>
        <header className="site-header">
          <Link href="/">
            {/* eslint-disable-next-line @next/next/no-img-element -- from this site, any size */}
            {logo ? <img src="/logo" alt={s?.shopName ?? ''} /> : <><LaserMark /> {s?.shopName ?? 'CozyForgeCA'}</>}
          </Link>
        </header>
        <main id="content" tabIndex={-1}>{children}</main>
        {s?.footer && <footer><p>{s.footer}</p></footer>}
      </body>
    </html>
  );
}
