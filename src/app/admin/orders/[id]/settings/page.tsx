import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { db } from '@/core/db';
import { requireOwner } from '@/features/access/session';
import { readOrder } from '@/features/orders/read';
import { readProducts } from '@/features/products/products';
import type { Changes } from '@/features/settings/field-types';
import { KEYS } from '@/features/settings/fields';
import { clean, resolve } from '@/features/settings/settings';
import { SettingsForm } from '@/features/settings/settings-form';
import { storedSettings } from '@/features/settings/shop';
import { saveSettings } from '../../../settings/actions';

export const metadata: Metadata = { title: 'Settings for one order' };

export default async function OrderSettings({ params }: PageProps<'/admin/orders/[id]/settings'>) {
  await requireOwner();
  const { id } = await params;
  const order = await readOrder(db(), id);
  if (!order) notFound();
  const product = (await readProducts(db())).find(p => p.id === order.productId);
  const [ofShop, ofProduct] = [clean(await storedSettings()), clean(product?.settings)];
  const sources = Object.fromEntries(KEYS.map(k => [k, k in ofProduct ? `from ${product!.name}` : k in ofShop ? 'from the shop' : 'standard']));
  return (
    <>
      <h1>Settings for {order.customerName}</h1>
      <p>These apply to this order only, from the next version you send. For a design already sent, use the time controls on the <Link href={`/admin/orders/${id}`}>order page</Link>.</p>
      <SettingsForm action={saveSettings} level="order" id={id} own={clean(order.settings) as Changes} defaults={resolve(ofShop, ofProduct)} sources={sources}
        groups={['approval', 'light', 'time', 'end', 'comments', 'customer', 'access', 'page', 'states', 'message']} />
    </>
  );
}
