import type { Metadata } from 'next';
import Link from 'next/link';
import { requireOwner } from '@/features/access/session';
import { storedSettings } from '@/features/settings/shop';
import { arrange, readArranged } from '@/features/studios/arrange';
import { EXAMPLES } from '@/features/studios/examples';
import { STUDIOS } from '@/features/studios/studios';
import { TemplatesForm } from './templates-form';

export const metadata: Metadata = { title: 'Templates' };

export default async function TemplatesPage() {
  await requireOwner();
  const arranged = readArranged((await storedSettings())._examples);
  const groups = STUDIOS.map(({ slug, title }) => ({
    slug, title, items: arrange(EXAMPLES, arranged).filter(e => e.studio === slug).map(e => ({ slug: e.slug, title: e.title, text: e.text, width: e.width, height: e.height })),
  })).filter(g => g.items.length > 0);
  return (
    <>
      <h1>Templates</h1>
      <p>Drag them into the order you like, or use the arrows. It counts for the design pages and for <Link href="/examples">the examples that visitors see</Link>. Visitors first say who the lamp is for, and then see these in turn: one of each group, starting with the first.</p>
      <TemplatesForm groups={groups} hidden={arranged.hidden} />
    </>
  );
}
