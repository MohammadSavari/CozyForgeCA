import { ActionForm } from '@/ui/action-form';
import { removeOrder } from '../../actions';
import type { OrderView } from '../load';
import { OrderId } from './order-id';

// Deletes the order with everything that belongs to it.
export function DeleteOrder({ view }: { view: OrderView }) {
  const { id, order } = view;
  return (
    <details className="card">
      <summary>Delete this order</summary>
      <ActionForm action={removeOrder}>
        <OrderId id={id} /><p>This deletes the order, its designs, files and comments, and the customer’s code stops working. It cannot be undone.</p>
        <button className="button danger" type="submit">Delete order #{order.id} for {order.customerName}</button>
      </ActionForm>
    </details>
  );
}
