import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { isOwner } from '@/features/access/session';
import { shop } from '@/features/settings/shop';
import { StudioPicture } from '@/features/studios/studio-picture';
import { STUDIOS } from '@/features/studios/studios';
import { OwnerNote } from '../owner-note';
import { openStudios } from '../public-links';

export const metadata: Metadata = { title: 'Design your own' };

export default async function TryPage() {
  const open = await openStudios();
  const shown = open.length ? open : await isOwner() ? STUDIOS : notFound();
  const s = await shop();
  return (
    <section className="gallery">
      <OwnerNote open={open.length > 0} />
      <header><h1>{s.tryTitle}</h1><p className="pre">{s.tryText}</p></header>
      <ul className="listings">{shown.map(x => <li key={x.slug}><Link href={`/try/${x.slug}`}><StudioPicture slug={x.slug} /><strong>{x.title}</strong></Link></li>)}</ul>
    </section>
  );
}
