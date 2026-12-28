import { when } from '@/features/orders/wording';
import type { OrderView } from '../load';

const EVENTS: Record<string, string> = {
  sent: 'Sent to the customer', opened: 'Opened by the customer', final: 'Design confirmed, no approval needed', approved: 'Approved', changes: 'Change requested', expired: 'Time ran out, your decision',
  extended: 'Time extended', deadline: 'New deadline set', paused: 'Paused', resumed: 'Resumed', reopened: 'Opened for an answer again', undone: 'Approval undone', step: 'Step', settings: 'New settings applied',
};
const WHO = { customer: 'customer', owner: 'you', auto: 'automatic' };

// What happened, newest first.
export function History({ view }: { view: OrderView }) {
  const { order, s, events } = view;
  return (
    <details className="card">
      <summary>History</summary>
      <ul className="history">
        {events.map((e, i) => <li key={i}>{when(e.at, s.zone)} · {EVENTS[e.kind] ?? e.kind}{e.kind === 'step' ? `: ${e.detail}` : e.detail ? ` (${e.detail})` : ''}{e.number ? ` · version ${e.number}` : ''} · {WHO[e.who]}</li>)}
        <li>{when(order.createdAt, s.zone)} · Order added</li>
      </ul>
    </details>
  );
}
