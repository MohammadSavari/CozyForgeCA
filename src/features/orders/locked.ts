import type { Database } from '../../core/db.ts';
import { Refused } from '../../core/refused.ts';
import { DESIGN, toDesign } from './designs.ts';
import * as rules from './rules.ts';
import type { Review, Who } from './rules.ts';
import type { Design } from './types.ts';

// The base of every action on an order, by the customer (customer.ts) and the owner (owner.ts).
//
// Everything that changes an order must run in a transaction: it first locks the order, then
// reads the time, then applies a deadline that has passed, and only then acts. So a click
// that arrives after the deadline cannot win, and two clicks at once count once.

export type Clock = () => Date;
export const realTime: Clock = () => new Date();

export interface Current { design: Design; review: Review; now: Date }

export async function lock(t: Database, orderId: string, clock: Clock): Promise<{ now: Date; current: Current | null }> {
  const { rows } = await t.query('select id from orders where id = $1 for update', [orderId]);
  if (!rows.length) throw new Refused('This order no longer exists.');
  const now = clock(); // only now, because the lock may have made us wait
  const found = (await t.query(`${DESIGN} where order_id = $1 and sent_number is not null order by sent_number desc limit 1`, [orderId])).rows[0];
  if (!found) return { now, current: null };
  const design = toDesign(found);
  const review = rules.settle(design.review!, now);
  if (review !== design.review) {
    await saveReview(t, design.id, review);
    await event(t, orderId, design.id, review.decision!, 'auto', review.decidedAt!);
  }
  return { now, current: { design, review, now } };
}

export async function saveReview(t: Database, designId: string, v: Review) {
  await t.query(
    `update designs set rules = $2, limit_ms = $3, deadline = $4, left_ms = $5, paused = $6, opened_at = $7, extended = $8,
       decision = $9, decided_at = $10, decided_by = $11 where id = $1`,
    [designId, JSON.stringify(v.rules), Math.round(v.limitMs), v.deadline, v.leftMs === null ? null : Math.round(v.leftMs), v.paused,
      v.openedAt, v.extended, v.decision, v.decidedAt, v.decidedBy]);
}

export async function event(t: Database, orderId: string, designId: string | null, kind: string, who: Who, at: Date, detail = '') {
  await t.query('insert into events (order_id, design_id, kind, who, detail, at) values ($1, $2, $3, $4, $5, $6)',
    [orderId, designId, kind, who, detail, at]);
}

export async function addComment(t: Database, orderId: string, designId: string | null, author: 'customer' | 'owner', kind: 'comment' | 'change', body: string, now: Date) {
  const text = body.replaceAll('\r\n', '\n').trim();
  if (!text) throw new Refused('Please write a comment first.');
  if (text.length > 4000) throw new Refused('Please keep it under 4000 characters.');
  const { rows } = await t.query('select count(*)::int as n from comments where order_id = $1', [orderId]);
  if ((rows[0]!.n as number) >= 500) throw new Refused('There are too many comments on this order.');
  await t.query('insert into comments (order_id, design_id, author, kind, body, created_at) values ($1, $2, $3, $4, $5, $6)',
    [orderId, designId, author, kind, text, now]);
}

// Applies a deadline that has passed.
export async function settleOrder(t: Database, orderId: string, clock: Clock = realTime) {
  await lock(t, orderId, clock);
}

export async function ordersDue(db: Database, now: Date): Promise<string[]> {
  const { rows } = await db.query(
    `select distinct order_id::text as id from designs d where decision is null and deadline <= $1
       and not exists (select 1 from designs n where n.order_id = d.order_id and n.sent_number > d.sent_number)`, [now]);
  return rows.map(r => r.id as string);
}
