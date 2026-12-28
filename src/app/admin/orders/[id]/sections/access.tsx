import Link from 'next/link';
import { whenExactly } from '@/features/orders/wording';
import { ActionForm } from '@/ui/action-form';
import { newCode } from '../../actions';
import type { OrderView } from '../load';
import { OrderId } from './order-id';

// The customer’s code, and settings for this order only.
export function Access({ view }: { view: OrderView }) {
  const { id, order, s, code, logins } = view;
  return (
    <section className="card">
      <h2>Access and settings</h2>
      <p>Code: <strong>{code ?? 'unknown'}</strong></p>
      <p>{logins.length ? 'The customer was here:' : 'The customer has not signed in yet.'}</p>
      {logins.length > 0 && <ul className="history">{logins.map((l, i) => <li key={i}>{whenExactly(l.at, s.zone)} · {l.kind === 'visit' ? 'came back' : 'signed in'}</li>)}</ul>}
      <div className="row">
        <Link className="button" href={`/admin/orders/${id}/settings`}>Settings for this order only{Object.keys(order.settings).length ? ` (${Object.keys(order.settings).length} own)` : ''}</Link>
        <ActionForm action={newCode}><OrderId id={id} /><button className="button" type="submit">Replace the code</button></ActionForm>
      </div>
    </section>
  );
}
