/* eslint-disable @next/next/no-img-element -- private pictures, which the image optimizer must not keep */
import type { Metadata } from 'next';
import Link from 'next/link';
import { TimeBar } from '@/components/graphics';
import { Dot, StateBadge, stateName } from '@/components/state-badge';
import { db, transaction } from '@/lib/db';
import { listOrders, ordersDue, settleOrder, stateOf, type State } from '@/lib/orders';
import { LaserMark } from '@/components/laser';
import { requireOwner, shop } from '@/lib/session';
import { nameAndColor } from '@/lib/settings';
import { span, when } from '@/lib/wording';

export const metadata: Metadata = { title: 'Orders' };
const STATES: State[] = ['design', 'waiting', 'changes', 'expired', 'approved'];

export default async function OrdersPage({ searchParams }: PageProps<'/admin'>) {
  await requireOwner();
  const s = await shop();
  const now = new Date();
  for (const id of await ordersDue(db(), now)) await transaction(t => settleOrder(t, id));
  const all = await listOrders(db());
  const { show, q } = await searchParams;
  const chosen = typeof show === 'string' ? show : '';
  const search = typeof q === 'string' ? q.trim().toLowerCase() : '';
  const last = s.steps.length ? nameAndColor(s.steps.at(-1)!).name : null; // orders at the last step are finished
  const inTab = (o: (typeof all)[number]) => {
    if (search) return [o.customerName, o.item, o.personalization, o.receiptId ?? '', o.id].some(t => t.toLowerCase().includes(search));
    const finished = last !== null && o.step === last;
    if (chosen === 'finished') return finished;
    if (chosen === 'unread') return o.unread > 0;
    return !finished && (!chosen || stateOf(o.review) === chosen);
  };
  const count = (state: State) => all.filter(o => stateOf(o.review) === state && !(last !== null && o.step === last)).length;
  const unread = all.filter(o => o.unread > 0).length;
  const tab = (key: string, label: string) => (
    <Link key={key} className="button" href={key ? `/admin?show=${key}` : '/admin'} aria-current={!search && chosen === key ? 'page' : undefined}>{label}</Link>
  );
  const shown = all.filter(inTab);
  // What the owner has to do, if anything.
  const next = (o: (typeof all)[number]) => {
    if (o.unread) return 'Read the new comment';
    if (o.draft) return 'Send the design to the customer';
    const state = stateOf(o.review);
    return state === 'design' ? 'Make the design' : state === 'changes' ? 'Make a new version' : state === 'expired' ? 'Decide yourself' : state === 'approved' && !o.step ? 'Engrave the lamp' : '';
  };

  return (
    <>
      <div className="row between"><h1>Orders</h1><Link className="button primary" href="/admin/orders/new">Add an order</Link></div>
      <ul className="tiles">
        {STATES.map(state => (
          <li key={state}>
            <Link href={`/admin?show=${state}`} aria-current={!search && chosen === state ? 'page' : undefined}>
              <strong>{count(state)}</strong><span><Dot s={s} state={state} /> {stateName(s, state)}</span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="filters">
        {tab('', 'All open')}
        {unread > 0 && tab('unread', `New comments (${unread})`)}
        {last && tab('finished', last)}
      </div>
      <form className="row" action="/admin"><label><span className="visually-hidden">Search orders</span><input type="search" name="q" defaultValue={search} placeholder="Name, text or order number" /></label><button className="button" type="submit">Search</button></form>
      {shown.length === 0 ? <p className="card">{all.length ? 'No orders here.' : 'No orders yet. Add the first one.'}</p> : (
        <ul className="orders">
          {shown.map(o => {
            const v = o.review;
            return (
              <li className="card order" key={o.id}>
                <div className="stage thumb">{o.pictureOf ? <img src={`/files/${o.pictureOf}/preview`} alt="" loading="lazy" /> : <LaserMark size={44} />}</div>
                <div className="stack tight">
                <div className="row between">
                  <h2><Link href={`/admin/orders/${o.id}`} prefetch={false}>{o.customerName}</Link></h2>
                  <span className="row">{o.unread > 0 && <span className="count">{o.unread} new</span>}<StateBadge s={s} state={stateOf(v)} step={o.step} /></span>
                </div>
                <p className="muted">
                  {[`#${o.id}`, o.productName ?? o.item, o.quantity > 1 ? `${o.quantity} pieces` : '', o.number ? `version ${o.number}` : '', o.draft ? 'new design not sent' : '', when(o.createdAt, s.zone)].filter(Boolean).join(' · ')}
                </p>
                {v && v.decision === null && (
                  <div>
                    {v.deadline && !v.paused && <TimeBar left={v.deadline.getTime() - now.getTime()} total={v.limitMs} />}
                    {v.paused ? 'Paused' : !v.deadline ? 'Time starts when opened' : v.deadline > now ? `${span(v.deadline.getTime() - now.getTime())} left` : 'Waiting to be opened'}
                    {!v.openedAt && <strong> · not opened yet</strong>}
                  </div>
                )}
                {next(o) && <p className="next">{next(o)}</p>}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
