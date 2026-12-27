import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CustomerView } from '@/components/customer-view';
import { db } from '@/lib/db';
import { readDesigns, readOrder, reviewIfSent } from '@/lib/orders';
import { requireOwner } from '@/lib/session';

// What the customer will see if the newest design is sent now.
export default async function PreviewPage({ params }: PageProps<'/admin/orders/[id]/preview'>) {
  await requireOwner();
  const { id } = await params;
  if (!(await readOrder(db(), id))) notFound();
  const newest = (await readDesigns(db(), id))[0];
  if (!newest) notFound();
  const draft = newest.review ? newest : { ...newest, ...(await reviewIfSent(db(), id, new Date())) };
  return (
    <>
      <p className="card"><span>This is what the customer sees. The buttons do nothing here. <Link href={`/admin/orders/${id}`}>Back to the order</Link></span></p>
      <CustomerView orderId={id} draft={draft} />
    </>
  );
}
