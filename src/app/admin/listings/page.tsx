/* eslint-disable @next/next/no-img-element -- photos of the shop, already small */
import type { Metadata } from 'next';
import Link from 'next/link';
import { db } from '@/core/db';
import { requireOwner } from '@/features/access/session';
import { priceText, readListings } from '@/features/listings/listings';
import { readProducts } from '@/features/products/products';
import { isOpen, shop } from '@/features/settings/shop';
import { StudioPicture } from '@/features/studios/studio-picture';
import { ActionForm } from '@/ui/action-form';
import { removeListing, switchListing } from './actions';
import { ListingForm } from './listing-form';

export const metadata: Metadata = { title: 'Listings' };

export default async function ListingsPage({ searchParams }: PageProps<'/admin/listings'>) {
  await requireOwner();
  const [listings, products, s, open] = [await readListings(db()), (await readProducts(db())).filter(p => !p.hidden), await shop(), await isOpen('shop')];
  const { id } = await searchParams;
  const chosen = listings.find(l => l.id === id);
  if (chosen) {
    return (
      <>
        <p><Link href="/admin/listings">← All listings</Link></p>
        <div className="row between"><h1>{chosen.title}</h1><Link className="button" href={`/shop/${chosen.id}`}>See it as a buyer</Link></div>
        <section className="card"><ListingForm key={`${chosen.id}-${chosen.photos.join()}`} listing={chosen} products={await readProducts(db())} currency={s.currency} /></section>
        <details className="card">
          <summary>Delete this listing</summary>
          <ActionForm action={removeListing}>
            <input type="hidden" name="id" value={chosen.id} />
            <p>Its photos are deleted too. Orders stay.</p>
            <button className="button danger" type="submit">Delete the listing</button>
          </ActionForm>
        </details>
      </>
    );
  }
  return (
    <>
      <div className="row between"><h1>Listings</h1><Link className="button" href="/shop">See the shop page</Link></div>
      {!open && <p className="status">The shop page is off, so only you can see it. Switch it on under <Link href="/admin/website">Website</Link>.</p>}
      {listings.length > 0 && (
        <ul className="orders lamp-types mid">
          {listings.map(l => (
            <li className="card" key={l.id}>
              {l.photos[0] ? <span className="stage studio-picture"><img src={`/shop/photos/${l.id}/${l.photos[0].split('/').pop()}`} alt="" loading="lazy" /></span> : <StudioPicture slug={l.studio ?? ''} />}
              <h2><Link href={`/admin/listings?id=${l.id}`}>{l.title}</Link></h2>
              <p className="muted">{priceText(l.priceCents, s.currency)} · {l.active ? 'visible' : 'hidden'}</p>
              <ActionForm action={switchListing}>
                <input type="hidden" name="id" value={l.id} /><input type="hidden" name="to" value={l.active ? 'off' : 'on'} />
                <button className="button" type="submit" aria-label={`${l.active ? 'Hide' : 'Show'}: ${l.title}`}>{l.active ? 'Hide' : 'Show'}</button>
              </ActionForm>
            </li>
          ))}
        </ul>
      )}
      <section className="card"><h2>Add a listing</h2><ListingForm products={products} currency={s.currency} /></section>
    </>
  );
}
