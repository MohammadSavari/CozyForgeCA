import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { db } from '@/core/db';
import { requireOwner } from '@/features/access/session';
import { currentDesign, readDesigns } from '@/features/orders/designs';
import { readWishes } from '@/features/orders/personalization';
import { orderSettings, readComments, readDrawn, readOrder } from '@/features/orders/read';
import { changeAsked } from '@/features/orders/types';
import { readProducts } from '@/features/products/products';
import { glowOf } from '@/features/studios/light';
import { shopExamples } from '@/features/studios/shop-examples';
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
  const usual = (await orderSettings(db(), id)).glow;
  const product = (await readProducts(db())).find(p => p.id === order.productId);
  const [designs, comments] = await Promise.all([readDesigns(db(), id), readComments(db(), id)]);
  const opened = designs.find(d => d.id === from && d.studio === page);
  const saved = opened?.state as { page: unknown } | null | undefined;
  const glow = glowOf(saved, usual);
  const drawn = saved ? null : await readDrawn(db(), id);
  return (
    <div className="stack wide">
      <div className="row between"><h1>{studio.title} for {order.customerName}{opened?.number ? `, from version ${opened.number}` : ''}</h1><Link className="button" href={`/admin/orders/${id}`}>Back to the order</Link></div>
      <StudioFrame key={`${page}-${String(from)}`} orderId={id} slug={page} page={studio.page} options={product?.studio === page ? product.options : {}}
        wishes={readWishes(order.personalization)} asked={order.personalization} change={changeAsked(currentDesign(designs), comments)} saved={saved ?? null} drawn={drawn?.studio === page ? drawn.state : null} examples={(await shopExamples()).filter(e => e.studio === page)} glow={glow} usual={usual} />
    </div>
  );
}
