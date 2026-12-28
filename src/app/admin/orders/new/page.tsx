import type { Metadata } from 'next';
import { ActionForm } from '@/components/action-form';
import { OrderFields } from '@/components/order-fields';
import { db } from '@/lib/db';
import { readProducts } from '@/lib/products';
import { requireOwner } from '@/lib/session';
import { addOrder } from '../../actions';

export const metadata: Metadata = { title: 'Add an order' };

export default async function NewOrder() {
  await requireOwner();
  return (
    <section className="card mid-form">
      <h1>Add an order</h1>
      <ActionForm action={addOrder}>
        <OrderFields products={await readProducts(db())} />
        <button className="button primary" type="submit">Add the order</button>
      </ActionForm>
    </section>
  );
}
