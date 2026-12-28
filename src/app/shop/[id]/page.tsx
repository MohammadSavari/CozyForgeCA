import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { db } from '@/core/db';
import { isOwner } from '@/features/access/session';
import { OPTIONAL } from '@/features/listings/buy';
import { priceText, readListing } from '@/features/listings/listings';
import { isOpen, shop } from '@/features/settings/shop';
import { shopExamples } from '@/features/studios/shop-examples';
import { STUDIOS } from '@/features/studios/studios';
import { listingPictures } from '../listing-picture';
import { Gallery } from './gallery';
import { OrderForm } from './order-form';

const visible = cache(async (id: string) => {
  const listing = await readListing(db(), id);
  return listing && ((listing.active && await isOpen('shop')) || await isOwner()) ? listing : null;
});

export async function generateMetadata({ params }: PageProps<'/shop/[id]'>): Promise<Metadata> {
  return { title: (await visible((await params).id))?.title ?? 'Shop' };
}

export default async function ListingPage({ params }: PageProps<'/shop/[id]'>) {
  const l = await visible((await params).id);
  if (!l) notFound();
  const s = await shop();
  const studio = STUDIOS.find(x => x.slug === l.studio);
  // A few are easier to choose from than all. Another one can be named in the box for wishes.
  const styles = (await shopExamples()).filter(e => e.studio === l.studio).slice(0, 5).map(e => e.title);
  const selling = l.active && await isOpen('shop');
  return (
    <>
      <p className="wide-page"><Link href="/shop">← {s.shopTitle}</Link></p>
      <article className="listing">
        <Gallery pictures={await listingPictures(l)} />
        <div className="stack">
          <h1>{l.title}</h1>
          <p className="price">{priceText(l.priceCents, s.currency)}</p>
          {l.highlights.length > 0 && <ul className="highlights">{l.highlights.map(h => <li key={h}>{h}</li>)}</ul>}
          {!selling && <p className="status">Only you can see this page. Visitors cannot order it now.</p>}
          <OrderForm listing={l.id} studio={studio?.slug ?? ''} asks={studio?.asks ?? []} optional={OPTIONAL} ask={l.ask} styles={styles} canTry={!!studio && await isOpen(studio.slug)}
            texts={{ button: s.orderButton, payment: s.paymentText, tryTitle: s.tryTitle }} disabled={!selling} />
        </div>
        {l.description && <section className="listing-text"><p className="pre">{l.description}</p></section>}
      </article>
    </>
  );
}
