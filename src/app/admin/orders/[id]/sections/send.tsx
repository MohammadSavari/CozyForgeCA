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
  const button = (text: string) => (
    <div className="row">
      <ActionForm action={send}><OrderId id={id} /><input type="hidden" name="design" value={draft.id} /><button className="button primary" type="submit">{text}</button></ActionForm>
      <Link className="button" href={`/admin/orders/${id}/preview`}>Preview as customer</Link>
    </div>
  );
  const change = <p className="muted"><Link href={`/admin/orders/${id}/settings`}>{ifSent.review.rules.needsApproval ? 'No approval needed for this order?' : 'Ask for approval on this order?'}</Link></p>;
  if (!ifSent.review.rules.needsApproval) {
    return (
      <section className="card" id="send">
        <h2>Confirm version {ifSent.number}</h2>
        <p>No approval is needed. When you confirm the design, it is final: the laser files are ready, and the customer can see it with their code.</p>
        {button('Confirm this design')}
        <details><summary>Message, if you want to show it to the customer</summary><CopyText label="Message" text={message(ifSent.review, ifSent.number)} /></details>
        {change}
      </section>
    );
  }
  return (
    <section className="card" id="send">
      <h2>Send version {ifSent.number} to the customer</h2>
      <p>1. Copy this message and send it to the customer on Etsy.</p>
      <CopyText label="Message" text={message(ifSent.review, ifSent.number)} />
      <p>2. Then press the button. The customer sees the design only from that moment{ifSent.review.deadline ? ', and their time starts' : ''}.</p>
      {button('I sent it')}
      {change}
    </section>
  );
}
