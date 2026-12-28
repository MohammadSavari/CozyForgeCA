import type { Metadata } from 'next';
import { requireOwner } from '@/features/access/session';
import { loadOrder } from './load';
import { Access } from './sections/access';
import { Comments } from './sections/comments';
import { DeleteOrder } from './sections/delete';
import { Head } from './sections/head';
import { History } from './sections/history';
import { MakeDesign } from './sections/make';
import { Personalization } from './sections/personalization';
import { SendDesign } from './sections/send';
import { CurrentVersion } from './sections/version';
import { Versions } from './sections/versions';

export const metadata: Metadata = { title: 'Order' };

export default async function OrderPage({ params }: PageProps<'/admin/orders/[id]'>) {
  await requireOwner();
  const view = await loadOrder((await params).id);
  return (
    <>
      <Head view={view} />
      {view.code === null && <p className="problem">The code cannot be read, because AUTH_SECRET has changed. Make a new code below.</p>}
      <div className="split">
        <div className="stack">
          {view.needsDesign && <MakeDesign view={view} />}
          <SendDesign view={view} />
          <CurrentVersion view={view} />
          <Comments view={view} />
          {!view.needsDesign && <MakeDesign view={view} />}
          <Versions view={view} />
        </div>
        <aside className="stack">
          <Personalization view={view} />
          <Access view={view} />
          <History view={view} />
          <DeleteOrder view={view} />
        </aside>
      </div>
    </>
  );
}
