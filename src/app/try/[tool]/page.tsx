import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { db } from '@/core/db';
import { isOwner } from '@/features/access/session';
import { readListings } from '@/features/listings/listings';
import { readProducts } from '@/features/products/products';
import { isOpen, shop } from '@/features/settings/shop';
import { shopExamples } from '@/features/studios/shop-examples';
import { STUDIOS } from '@/features/studios/studios';
import { OwnerNote } from '../../owner-note';
import { TryFrame } from './try-frame';

export const metadata: Metadata = { title: 'Design your own' };

// A design page for visitors. Open once the owner has switched it on.
export default async function TryToolPage({ params }: PageProps<'/try/[tool]'>) {
  const { tool } = await params;
  const studio = STUDIOS.find(s => s.slug === tool);
  if (!studio || (!(await isOpen(tool)) && !(await isOwner()))) notFound();
  const s = await shop();
  const listing = await isOpen('shop') ? (await readListings(db())).find(l => l.active && l.studio === tool) : undefined;
  // The sizes of the lamp type, so that the design fits the stand.
  const products = await readProducts(db());
  const product = products.find(p => p.id === listing?.productId) ?? products.find(p => p.studio === tool && !p.hidden);
  return (
    <div className="stack wide">
      <div className="row between"><h1>{s.tryTitle}: {studio.title}</h1><Link className="button" href="/try">Back</Link></div>
      <OwnerNote open={await isOpen(tool)} />
      <TryFrame slug={tool} page={studio.page} options={product?.options ?? {}} examples={(await shopExamples()).filter(e => e.studio === tool).slice(0, 6)} glow={s.glow}
        order={listing ? `/shop/${listing.id}` : null} texts={{ text: s.tryText, order: s.tryOrder, privacy: tool === 'name-lamp' ? '' : s.tryPrivacy }} />
    </div>
  );
}
