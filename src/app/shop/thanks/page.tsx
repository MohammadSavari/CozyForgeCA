import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { db } from '@/core/db';
import { authSecret } from '@/core/env';
import { requireCustomer } from '@/features/access/session';
import { readOrderCode } from '@/features/orders/manage';
import { readOrder } from '@/features/orders/read';
import { shop } from '@/features/settings/shop';
import { ForgetDesign } from './forget-design';

export const metadata: Metadata = { title: 'Thank you' };

// After an order. Only for the one who placed it, and only for orders from the shop page.
export default async function ThanksPage() {
  const id = await requireCustomer();
  const order = await readOrder(db(), id);
  if (order?.source !== 'shop') redirect('/design');
  const [s, code] = [await shop(), await readOrderCode(db(), authSecret(), id)];
  return (
    <section className="card mid-form">
      <ForgetDesign />
      <h1>{s.thanksTitle}</h1>
      <p className="pre">{s.thanksText}</p>
      <p className="order-code">{code}</p>
      <h2>Your order</h2>
      <p>{order.item}</p>
      <p className="pre" dir="auto">{order.personalization}</p>
      <p><Link className="button" href="/design">{s.enterButton}</Link></p>
    </section>
  );
}
