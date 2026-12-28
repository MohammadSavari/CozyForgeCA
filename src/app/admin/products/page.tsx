import type { Metadata } from 'next';
import Link from 'next/link';
import { db } from '@/core/db';
import { requireOwner } from '@/features/access/session';
import { readProducts } from '@/features/products/products';
import type { Changes } from '@/features/settings/field-types';
import { KEYS } from '@/features/settings/fields';
import { clean, resolve } from '@/features/settings/settings';
import { SettingsForm } from '@/features/settings/settings-form';
import { storedSettings } from '@/features/settings/shop';
import { StudioPicture } from '@/features/studios/studio-picture';
import { STUDIOS } from '@/features/studios/studios';
import { ActionForm } from '@/ui/action-form';
import { saveSettings } from '../settings/actions';
import { removeProduct } from './actions';
import { ProductForm } from './product-form';

export const metadata: Metadata = { title: 'Lamp types' };

export default async function ProductsPage({ searchParams }: PageProps<'/admin/products'>) {
  await requireOwner();
  const [products, ofShop] = [await readProducts(db()), clean(await storedSettings())];
  const { id } = await searchParams;
  const chosen = products.find(p => p.id === id);
  if (chosen) {
    const sources = Object.fromEntries(KEYS.map(k => [k, k in ofShop ? 'from the shop' : 'standard']));
    return (
      <>
        <p><Link href="/admin/products">← All lamp types</Link></p>
        <h1>{chosen.name}</h1>
        <section className="card"><ProductForm key={chosen.id} product={chosen} studios={STUDIOS} /></section>
        <h2>Settings for this lamp type</h2>
        <SettingsForm action={saveSettings} level="product" id={chosen.id} own={clean(chosen.settings) as Changes} defaults={resolve(ofShop)} sources={sources}
          groups={['approval', 'light', 'time', 'end', 'comments', 'customer', 'access', 'page', 'states', 'message']} />
        <details className="card">
          <summary>Delete this lamp type</summary>
          <ActionForm action={removeProduct}>
            <input type="hidden" name="id" value={chosen.id} />
            <p>Its orders stay, but lose their lamp type and its settings.</p>
            <button className="button danger" type="submit">Delete {chosen.name}</button>
          </ActionForm>
        </details>
      </>
    );
  }
  return (
    <>
      <h1>Lamp types</h1>
      <ul className="orders lamp-types mid">
        {products.map(p => (
          <li className="card" key={p.id}>
            <StudioPicture slug={p.studio} />
            <h2><Link href={`/admin/products?id=${p.id}`}>{p.name}</Link></h2>
            <p className="muted">
              {[p.studio === 'upload' ? 'Made elsewhere, then uploaded' : p.name === STUDIOS.find(s => s.slug === p.studio)?.title ? '' : STUDIOS.find(s => s.slug === p.studio)?.title, Object.keys(p.settings).length ? `${Object.keys(p.settings).length} own setting${Object.keys(p.settings).length > 1 ? 's' : ''}` : '', p.hidden ? 'hidden' : ''].filter(Boolean).join(' · ')}
            </p>
          </li>
        ))}
      </ul>
      <section className="card"><h2>Add a lamp type</h2><ProductForm studios={STUDIOS} /></section>
    </>
  );
}
