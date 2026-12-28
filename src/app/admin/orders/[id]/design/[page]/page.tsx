import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { db } from '@/core/db';
import { requireOwner } from '@/features/access/session';
import { readDesigns } from '@/features/orders/designs';
import { readWishes } from '@/features/orders/personalization';
import { orderSettings, readOrder } from '@/features/orders/read';
import { readProducts } from '@/features/products/products';
import { EXAMPLES } from '@/features/studios/examples';
import { STUDIOS } from '@/features/studios/studios';
import { StudioFrame } from './studio-frame';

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
      <StudioFrame key={`${page}-${String(from)}`} orderId={id} slug={page} page={studio.page} options={product?.studio === page ? product.options : {}}
        wishes={readWishes(order.personalization)} asked={order.personalization} saved={saved ?? null} examples={EXAMPLES.filter(e => e.studio === page)} glow={glow} usual={usual} />
    </div>
  );
}
