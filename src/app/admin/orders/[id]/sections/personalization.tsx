import { ActionForm } from '@/ui/action-form';
import { changeOrder } from '../../actions';
import { OrderFields } from '../../order-fields';
import type { OrderView } from '../load';
import { OrderId } from './order-id';

// What the customer asked for.
export function Personalization({ view }: { view: OrderView }) {
  const { id, order, products } = view;
  return (
    <section className="card">
      <h2>Personalization</h2>
      <p className="pre" dir="auto">{order.personalization || 'Nothing entered.'}</p>
      {order.contact && <p>Email: <a href={`mailto:${order.contact}`}>{order.contact}</a></p>}
      {order.note && <><h3>Private note</h3><p className="pre">{order.note}</p></>}
      <details>
        <summary>Change these details</summary>
        <ActionForm action={changeOrder}><OrderId id={id} /><OrderFields products={products} order={order} /><button className="button" type="submit">Save</button></ActionForm>
      </details>
    </section>
  );
}
