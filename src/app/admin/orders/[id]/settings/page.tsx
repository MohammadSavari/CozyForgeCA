import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { SettingsForm } from '@/components/settings-form';
import { db } from '@/lib/db';
import { readOrder, shopSettings } from '@/lib/orders';
import { readProducts } from '@/lib/products';
import { requireOwner } from '@/lib/session';
import { clean, KEYS, resolve, type Changes } from '@/lib/settings';

export const metadata: Metadata = { title: 'Settings for one order' };

export default async function OrderSettings({ params }: PageProps<'/admin/orders/[id]/settings'>) {
  await requireOwner();
  const { id } = await params;
  const order = await readOrder(db(), id);
  if (!order) notFound();
  const product = (await readProducts(db())).find(p => p.id === order.productId);
  const [ofShop, ofProduct] = [clean(await shopSettings(db())), clean(product?.settings)];
  const sources = Object.fromEntries(KEYS.map(k => [k, k in ofProduct ? `from ${product!.name}` : k in ofShop ? 'from the shop' : 'standard']));
  return (
    <>
      <h1>Settings for {order.customerName}</h1>
      <p>These apply to this order only, from the next version you send. For a design already sent, use the time controls on the <Link href={`/admin/orders/${id}`}>order page</Link>.</p>
      <SettingsForm level="order" id={id} own={clean(order.settings) as Changes} defaults={resolve(ofShop, ofProduct)} sources={sources}
        groups={['light', 'time', 'end', 'comments', 'customer', 'access', 'page', 'states', 'message']} />
    </>
  );
}
