import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { StudioFrame } from '@/components/studio-frame';
import { db } from '@/lib/db';
import { orderSettings, readDesigns, readOrder } from '@/lib/orders';
import { readWishes } from '@/lib/personalization';
import { readProducts } from '@/lib/products';
import { requireOwner } from '@/lib/session';
import { STUDIOS } from '../../../../../../../studios/index';

export const metadata: Metadata = { title: 'Design' };

export default async function DesignPage({ params, searchParams }: PageProps<'/admin/orders/[id]/design/[page]'>) {
  await requireOwner();
  const { id, page } = await params;
  const { from } = await searchParams;
  const studio = STUDIOS.find(s => s.slug === page);
  const order = await readOrder(db(), id);
  if (!studio || !order) notFound();
  // Designs made before the light was a setting were shown in blue.
  const usual = (await orderSettings(db(), id)).glow;
  const product = (await readProducts(db())).find(p => p.id === order.productId);
  const saved = (await readDesigns(db(), id)).find(d => d.id === from && d.studio === page)?.state as { page: unknown; glow: string } | undefined;
  const glow = saved && saved.glow !== '#8fd3ff' ? saved.glow : usual;
  return (
    <div className="stack wide">
      <div className="row between"><h1>{studio.title} for {order.customerName}</h1><Link className="button" href={`/admin/orders/${id}`}>Back to the order</Link></div>
      <details className="card" open><summary>Personalization</summary><p className="pre" dir="auto">{order.personalization || 'Nothing entered.'}</p></details>
      <StudioFrame key={`${page}-${String(from)}`} orderId={id} slug={page} page={studio.page} options={product?.studio === page ? product.options : {}}
        wishes={readWishes(order.personalization)} saved={saved ?? null} glow={glow} usual={usual} />
    </div>
  );
}
