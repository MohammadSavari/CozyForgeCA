import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { db } from '@/core/db';
import { isOwner } from '@/features/access/session';
import { priceText, readListings } from '@/features/listings/listings';
import { isOpen, shop } from '@/features/settings/shop';
import { OwnerNote } from '../owner-note';
import { listingPictures } from './listing-picture';

export const metadata: Metadata = { title: 'Shop' };

// Open to everyone once the owner has switched it on.
export default async function ShopPage() {
  if (!(await isOpen('shop')) && !(await isOwner())) notFound();
  const s = await shop();
  const listings = (await readListings(db())).filter(l => l.active);
  const cards = await Promise.all(listings.map(async l => ({ l, picture: (await listingPictures(l))[0] })));
  return (
    <section className="gallery">
      <OwnerNote open={await isOpen('shop')} />
      <header><h1>{s.shopTitle}</h1><p className="pre">{s.shopText}</p></header>
      {cards.length === 0 && <p>Nothing here yet. Please come back later.</p>}
      <ul className="listings">
        {cards.map(({ l, picture }) => (
          <li key={l.id}><Link href={`/shop/${l.id}`}><span className="listing-picture window">{picture}</span><strong>{l.title}</strong><span>{priceText(l.priceCents, s.currency)}</span></Link></li>
        ))}
      </ul>
    </section>
  );
}
