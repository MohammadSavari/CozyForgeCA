import Link from 'next/link';
import { ActionForm } from '@/ui/action-form';
import { CopyText } from '@/ui/copy-text';
import { send } from '../../actions';
import type { OrderView } from '../load';
import { OrderId } from './order-id';

// The newest design is not with the customer yet.
export function SendDesign({ view }: { view: OrderView }) {
  const { id, draft, ifSent, message } = view;
  if (!draft || !ifSent) return null;
  return (
    <section className="card" id="send">
      <h2>Send version {ifSent.number} to the customer</h2>
      <p>1. Copy this message and send it to the customer on Etsy.</p>
      <CopyText label="Message" text={message(ifSent.review, ifSent.number)} />
      <p>2. Then press the button. The customer sees the design only from that moment{ifSent.review.deadline ? ', and their time starts' : ''}.</p>
      <div className="row">
        <ActionForm action={send}><OrderId id={id} /><input type="hidden" name="design" value={draft.id} /><button className="button primary" type="submit">I sent it</button></ActionForm>
        <Link className="button" href={`/admin/orders/${id}/preview`}>Preview as customer</Link>
      </div>
    </section>
  );
}
