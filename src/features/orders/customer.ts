import type { Database } from '../../core/db.ts';
import { Refused } from '../../core/refused.ts';
import { addComment, event, lock, realTime, saveReview, type Clock, type Current } from './locked.ts';
import { changesAsked, orderSettings } from './read.ts';
import * as rules from './rules.ts';

// What the customer does. Each must run in a transaction: see locked.ts.

// "designId" is the version on their screen. If a newer one was sent meanwhile, nothing happens.
async function customerActs(t: Database, orderId: string, designId: string, clock: Clock): Promise<Current> {
  const { current } = await lock(t, orderId, clock);
  if (!current || current.design.id !== designId) throw new Refused('There is a newer version. Please look at it first.');
  return current;
}

export async function openDesign(t: Database, orderId: string, clock: Clock = realTime) {
  const { now, current } = await lock(t, orderId, clock);
  await t.query("update comments set read_at = $2 where order_id = $1 and author = 'owner' and read_at is null", [orderId, now]);
  if (!current || current.review.openedAt) return;
  await saveReview(t, current.design.id, rules.open(current.review, now));
  await event(t, orderId, current.design.id, 'opened', 'customer', now);
}

export async function customerComments(t: Database, orderId: string, designId: string, body: string, clock: Clock = realTime) {
  const { design, review, now } = await customerActs(t, orderId, designId, clock);
  // The setting of today, not the one kept with the version: the owner can close or open this at any time.
  if (review.decision === 'approved' && !(await orderSettings(t, orderId)).lateComments) throw new Refused('Comments are closed for this design.');
  await addComment(t, orderId, design.id, 'customer', 'comment', body, now);
  await saveReview(t, design.id, rules.comment(review, now));
}

export async function customerAsksChange(t: Database, orderId: string, designId: string, body: string, clock: Clock = realTime) {
  const { design, review, now } = await customerActs(t, orderId, designId, clock);
  const may = rules.mayAskChange(review, await changesAsked(t, orderId));
  if (may === 'no') {
    throw new Refused(review.decision === 'approved' ? 'This design is already approved.'
      : review.decision === 'changes' ? 'You already asked for a change. You can still add a comment.' : 'No more changes are included. You can still comment or approve.');
  }
  await addComment(t, orderId, design.id, 'customer', 'change', body, now);
  await saveReview(t, design.id, rules.askChange(review, now));
  await event(t, orderId, design.id, 'changes', 'customer', now, may === 'extra' ? 'more than the included changes' : '');
}

export async function customerApproves(t: Database, orderId: string, designId: string, ticked: number, clock: Clock = realTime) {
  const { design, review, now } = await customerActs(t, orderId, designId, clock);
  if (review.decision === 'approved') return; // a second click, or the time ran out a moment ago
  if (!rules.isOpen(review)) throw new Refused('You asked for a change, so this version can no longer be approved.');
  if (ticked < review.rules.checklist.length) throw new Refused('Please tick every box first.');
  await saveReview(t, design.id, rules.approve(review, 'customer', now));
  await event(t, orderId, design.id, 'approved', 'customer', now);
}

export async function customerExtends(t: Database, orderId: string, designId: string, clock: Clock = realTime) {
  const { design, review, now } = await customerActs(t, orderId, designId, clock);
  if (!rules.mayExtend(review)) throw new Refused('The time cannot be extended any more.');
  await saveReview(t, design.id, { ...rules.extend(review, review.rules.extendBy * 60_000, now), extended: true });
  await event(t, orderId, design.id, 'extended', 'customer', now);
}

export async function customerUndoes(t: Database, orderId: string, designId: string, clock: Clock = realTime) {
  const { design, review, now } = await customerActs(t, orderId, designId, clock);
  const until = rules.undoUntil(review);
  const { rows } = await t.query('select step from orders where id = $1', [orderId]);
  if (!until || now >= until || rows[0]!.step !== null) throw new Refused('The approval can no longer be undone.');
  await saveReview(t, design.id, rules.reopen(review, now));
  await event(t, orderId, design.id, 'undone', 'customer', now);
}
