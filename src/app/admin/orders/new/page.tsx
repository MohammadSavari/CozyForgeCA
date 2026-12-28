import type { Metadata } from 'next';
import { db } from '@/core/db';
import { requireOwner } from '@/features/access/session';
import { readProducts } from '@/features/products/products';
import { ActionForm } from '@/ui/action-form';
import { addOrder } from '../actions';
import { OrderFields } from '../order-fields';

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
