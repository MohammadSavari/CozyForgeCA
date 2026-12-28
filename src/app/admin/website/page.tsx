import type { Metadata } from 'next';
import Link from 'next/link';
import { db } from '@/core/db';
import { requireOwner } from '@/features/access/session';
import { readListings } from '@/features/listings/listings';
import { storedSettings } from '@/features/settings/shop';
import { readOpen } from '@/features/settings/store';
import { StudioPicture } from '@/features/studios/studio-picture';
import { STUDIOS } from '@/features/studios/studios';
import { ActionForm } from '@/ui/action-form';
import { saveOpen } from './actions';

export const metadata: Metadata = { title: 'Website' };

const Switch = ({ name, on, label }: { name: string; on: boolean; label: string }) => (
  <label className="switch"><input type="checkbox" role="switch" name={`open:${name}`} defaultChecked={on} /> {label}</label>
);

// What visitors may use. Everything is off until it is switched on here.
export default async function WebsitePage() {
  await requireOwner();
  const open = readOpen(await storedSettings());
  const listings = (await readListings(db())).filter(l => l.active);
  return (
    <>
      <h1>Website</h1>
      <p>Choose what visitors may use. Everything here is off until you switch it on. While you are signed in, you can open the pages even when they are off; visitors then get “Page not found”.</p>
      <ActionForm action={saveOpen}>
        <section className="card">
          <h2>Let visitors try the designs</h2>
          <p>They use the same design pages as you, without the settings for your workshop. Nothing they do changes your orders or templates. <Link href="/try">Look at the page</Link></p>
          <ul className="switches">
            {STUDIOS.map(s => <li key={s.slug}><StudioPicture slug={s.slug} /><Switch name={s.slug} on={open.includes(s.slug)} label={s.title} /></li>)}
          </ul>
          <p className="muted">Each drawing is work for your server, so every visitor has a limit for each hour. Maps are fetched from the free OpenStreetMap servers: mention that in your privacy text.</p>
        </section>
        <section className="card">
          <h2>Shop page</h2>
          <p>Shows your <Link href="/admin/listings">listings</Link> ({listings.length} visible) with an order form. Orders arrive in your order list. The site takes no payment. <Link href="/shop">Look at the page</Link></p>
          <Switch name="shop" on={open.includes('shop')} label="Shop page" />
          <p className="muted">Customers who found you on Etsy also come to this website. Etsy does not allow sellers to lead them to buy outside Etsy, so read its Seller Policy before you switch this on. The page with a customer’s own design never links to the shop.</p>
        </section>
        <div className="sticky"><button className="button primary" type="submit">Save</button></div>
      </ActionForm>
    </>
  );
}
