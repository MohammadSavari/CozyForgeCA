import { when } from '@/features/orders/wording';
import { ActionForm } from '@/ui/action-form';
import { answer } from '../../actions';
import type { OrderView } from '../load';
import { OrderId } from './order-id';

// What the customer and the owner wrote.
export function Comments({ view }: { view: OrderView }) {
  const { id, order, s, comments } = view;
  return (
    <section className="card" id="comments">
      <h2>Comments</h2>
      {comments.length === 0 ? <p className="muted">None yet.</p> : (
        <ul className="comments">
          {comments.map(c => (
            <li key={c.id} className={c.author === 'owner' ? 'mine' : undefined}>
              <p className="muted">{c.author === 'owner' ? 'You' : order.customerName}{c.number ? ` · version ${c.number}` : ''} · {when(c.createdAt, s.zone)}{c.author === 'customer' && !c.readAt && <> <span className="count">new</span></>}</p>
              {c.kind === 'change' && <p><strong>Asks for a change:</strong></p>}
              <p className="pre" dir="auto">{c.body}</p>
            </li>
          ))}
        </ul>
      )}
      <ActionForm action={answer} clear>
        <OrderId id={id} />
        <label>Your answer<textarea name="body" required maxLength={4000} /></label>
        <p className="muted">The customer sees it on their page. They get no notification, so also tell them on Etsy.</p>
        <button className="button" type="submit">Answer</button>
      </ActionForm>
    </section>
  );
}
