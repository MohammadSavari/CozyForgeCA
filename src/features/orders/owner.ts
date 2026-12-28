import type { Database } from '../../core/db.ts';
import { Refused } from '../../core/refused.ts';
import { addComment, event, lock, realTime, saveReview, type Clock } from './locked.ts';
import { orderSettings } from './read.ts';
import * as rules from './rules.ts';

// What the owner does with a design. Each must run in a transaction: see locked.ts.

// Starts the customer's time, or makes the design final if no approval is needed. The rules of this moment are kept with the version.
export async function sendDesign(t: Database, orderId: string, designId: string, clock: Clock = realTime) {
  const { now, current } = await lock(t, orderId, clock);
  const { rows } = await t.query('select sent_number from designs where id = $1 and order_id = $2', [designId, orderId]);
  if (!rows.length) throw new Refused('This design no longer exists.');
  if (rows[0]!.sent_number !== null) return; // a second click
  const review = rules.send(await orderSettings(t, orderId), now, current?.review ?? null);
  await t.query('update designs set sent_number = $2, sent_at = $3, rules = $4, limit_ms = $5 where id = $1',
    [designId, (current?.design.number ?? 0) + 1, now, JSON.stringify(review.rules), review.limitMs]);
  await saveReview(t, designId, review);
  await t.query('update orders set step = null where id = $1', [orderId]);
  await event(t, orderId, designId, review.rules.needsApproval ? 'sent' : 'final', 'owner', now);
}

export type OwnerAction =
  | { do: 'extend'; minutes: number } | { do: 'deadline'; at: Date }
  | { do: 'pause' } | { do: 'resume' } | { do: 'approve' } | { do: 'reopen' };

export async function ownerActs(t: Database, orderId: string, action: OwnerAction, clock: Clock = realTime) {
  const { now, current } = await lock(t, orderId, clock);
  if (!current) throw new Refused('No design was sent yet.');
  const { design, review } = current;
  let next = review;
  switch (action.do) {
    case 'extend':
      if (!Number.isFinite(action.minutes) || action.minutes < 1 || action.minutes > 525_600) throw new Refused('Enter a time from 1 minute to 365 days.');
      if (review.decision === 'approved') throw new Refused('This design is approved. Reopen it first.');
      next = rules.extend(review, action.minutes * 60_000, now);
      break;
    case 'deadline':
      if (!(action.at > now)) throw new Refused('The deadline must be in the future.');
      if (review.decision === 'approved') throw new Refused('This design is approved. Reopen it first.');
      next = rules.setDeadline(review, action.at);
      break;
    case 'pause': next = rules.pause(review, 'owner', now); break;
    case 'resume': next = rules.resume(review, now); break;
    case 'approve': if (review.decision !== 'approved') next = rules.approve(review, 'owner', now); break;
    case 'reopen': if (review.decision) next = rules.reopen(review, now); break;
  }
  if (next === review) return;
  await saveReview(t, design.id, next);
  if (action.do === 'reopen') await t.query('update orders set step = null where id = $1', [orderId]);
  const past = { extend: 'extended', deadline: 'deadline', pause: 'paused', resume: 'resumed', approve: 'approved', reopen: 'reopened' } as const;
  await event(t, orderId, design.id, past[action.do], 'owner', now);
}

export async function ownerComments(t: Database, orderId: string, body: string, clock: Clock = realTime) {
  const { now, current } = await lock(t, orderId, clock);
  await addComment(t, orderId, current?.design.id ?? null, 'owner', 'comment', body, now);
  if (current) await saveReview(t, current.design.id, rules.answer(current.review, now));
}

export async function setStep(t: Database, orderId: string, step: string | null, clock: Clock = realTime) {
  const { now, current } = await lock(t, orderId, clock);
  if (step !== null && current?.review.decision !== 'approved') throw new Refused('The design is not approved yet.');
  await t.query('update orders set step = $2 where id = $1', [orderId, step]);
  await event(t, orderId, current?.design.id ?? null, 'step', 'owner', now, step ?? 'none');
}

// Gives designs that are waiting the settings of today. A customer's deadline may move later, never earlier.
export async function applyToWaiting(t: Database, clock: Clock = realTime): Promise<number> {
  const { rows } = await t.query("select distinct order_id::text as id from designs where decision is null and sent_at is not null order by 1");
  let count = 0;
  for (const { id } of rows as { id: string }[]) {
    const { current, now } = await lock(t, id, clock);
    if (!current || current.review.decision) continue;
    const { review, design } = current;
    const today = await orderSettings(t, id);
    // Whoever was asked for an answer may still give it.
    const next = { ...review, rules: { ...today, needsApproval: true } };
    if (review.deadline && today.limit !== review.rules.limit) {
      const later = rules.addTime(today.startsAt === 'opened' && review.openedAt ? review.openedAt : review.sentAt, today.limit * 60_000, today);
      if (later > review.deadline) Object.assign(next, { deadline: later, limitMs: today.limit * 60_000 });
    } else if (!review.deadline && !review.paused) {
      next.limitMs = today.limit * 60_000;
      if (today.startsAt === 'sent') next.deadline = rules.addTime(now, next.limitMs, today);
    }
    await saveReview(t, design.id, next);
    await event(t, id, design.id, 'settings', 'owner', now);
    count++;
  }
  return count;
}
