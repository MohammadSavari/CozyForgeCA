import { notFound } from 'next/navigation';
import { db, transaction } from '@/core/db';
import { authSecret, siteAddress } from '@/core/env';
import { readLogins } from '@/features/access/logins';
import { currentDesign, readDesigns } from '@/features/orders/designs';
import { settleOrder } from '@/features/orders/locked';
import { markRead, readOrderCode } from '@/features/orders/manage';
import { orderSettings, readComments, readEvents, readOrder, reviewIfSent } from '@/features/orders/read';
import { undoUntil, type Review } from '@/features/orders/rules';
import { stateOf } from '@/features/orders/types';
import { messageToCopy } from '@/features/orders/wording';
import { readProducts } from '@/features/products/products';
import { nameAndColor } from '@/features/settings/text';
import { STUDIOS } from '@/features/studios/studios';

// Everything the sections of the order page show, and what it means for the owner.
export async function loadOrder(id: string) {
  if (!(await readOrder(db(), id))) notFound();
  await transaction(t => settleOrder(t, id));
  const now = new Date();
  const [order, s, designs, comments, events, code, products, logins] = await Promise.all([
    readOrder(db(), id), orderSettings(db(), id), readDesigns(db(), id), readComments(db(), id),
    readEvents(db(), id), readOrderCode(db(), authSecret(), id), readProducts(db()), readLogins(db(), 10, id),
  ]);
  if (!order) notFound(); // deleted a moment ago
  await markRead(db(), id);

  const current = currentDesign(designs);
  const v = current?.review ?? null;
  const state = stateOf(v);
  const draft = designs[0]?.number === null ? designs[0] : null;
  const product = products.find(p => p.id === order.productId);
  const studio = STUDIOS.find(x => x.slug === product?.studio);
  const ifSent = draft ? await reviewIfSent(db(), id, now) : null;
  const message = (review: Review, number: number) =>
    messageToCopy(s, review, { name: order.customerName, code: code ?? '?????-?????', site: siteAddress(), number });
  const undoEnd = v && order.step === null ? undoUntil(v) : null;
  const needsDesign = !draft && (state === 'design' || state === 'changes');

  // Where the order is: design, send, answer, then the shop's own steps.
  const steps = s.steps.map(line => nameAndColor(line).name);
  const at = state === 'approved' ? 3 + steps.indexOf(order.step ?? '') + 1 : state === 'design' && !draft ? 0 : draft || state === 'changes' ? 1 : 2;

  const unread = comments.some(c => c.author === 'customer' && !c.readAt);
  // The one thing to do now, as a button at the top.
  const next: [string, string] | null = unread ? ['#comments', 'Read the new comment'] : draft ? ['#send', 'Send the design to the customer']
    : needsDesign ? [studio ? `/admin/orders/${id}/design/${studio.slug}` : '#make', state === 'changes' ? 'Make a new version' : 'Make the design']
    : state === 'expired' ? ['#answer', 'Decide yourself'] : state === 'approved' && !order.step && current?.pdfKey ? [`/files/${current.id}/pdf`, 'Get the laser PDF'] : null;

  return { id, now, order, s, designs, comments, events, code, products, logins, current, v, state, draft, product, studio, ifSent, message, undoEnd, needsDesign, steps, at, next };
}

export type OrderView = Awaited<ReturnType<typeof loadOrder>>;
