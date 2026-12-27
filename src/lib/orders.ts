import type { Database } from '../../db/migrations.mts';
import { codeHash, newCode, seal, unseal } from './accounts.ts';
import * as rules from './rules.ts';
import type { Review, Who } from './rules.ts';
import { resolve, type Changes, type Settings } from './settings.ts';

// Orders, designs, comments and every action on them. No Next.js here, so it can be tested.
//
// Everything that changes an order must run in a transaction: it first locks the order, then
// reads the time, then applies a deadline that has passed, and only then acts. So a click
// that arrives after the deadline cannot win, and two clicks at once count once.

export type Clock = () => Date;
const realTime: Clock = () => new Date();

// A request that cannot be done. The message is shown to the person.
export class Refused extends Error {}

export interface Order {
  id: string;
  productId: string | null;
  productName: string | null;
  source: 'manual' | 'etsy';
  receiptId: string | null;
  quantity: number;
  customerName: string;
  item: string;
  personalization: string;
  note: string;
  settings: Changes;
  step: string | null;
  createdAt: Date;
}

export interface Design {
  id: string;
  studio: string;
  state: unknown;
  widthMm: number | null;
  heightMm: number | null;
  texts: string[];
  message: string;
  previewKey: string;
  svgKey: string | null;
  pdfKey: string | null;
  createdAt: Date;
  number: number | null; // the version the customer sees; null = not sent
  review: Review | null;
}

export interface Comment {
  id: string;
  number: number | null;
  author: 'customer' | 'owner';
  kind: 'comment' | 'change';
  body: string;
  createdAt: Date;
  readAt: Date | null;
}

export interface OrderEvent {
  kind: string;
  who: Who;
  detail: string;
  number: number | null;
  at: Date;
}

export type State = 'design' | 'waiting' | 'changes' | 'expired' | 'approved';
export const stateOf = (v: Review | null): State => (!v ? 'design' : v.decision ?? 'waiting');

/* ---------- reading ---------- */

const ORDER = `select o.id::text, o.product_id::text as "productId", p.name as "productName", o.source, o.etsy_receipt_id as "receiptId",
  o.quantity, o.customer_name as "customerName", o.item, o.personalization, o.note, o.settings, o.step, o.created_at as "createdAt"
  from orders o left join products p on p.id = o.product_id`;

const DESIGN = `select id::text, order_id::text, studio, state, width_mm, height_mm, texts, message, preview_key, svg_key, pdf_key, created_at,
  sent_number, sent_at, rules, limit_ms::float8, deadline, left_ms::float8, paused, opened_at, extended, decision, decided_at, decided_by from designs`;

function toDesign(r: Record<string, unknown>): Design {
  return {
    id: r.id as string, studio: r.studio as string, state: r.state, widthMm: r.width_mm as number | null, heightMm: r.height_mm as number | null,
    texts: r.texts as string[], message: r.message as string, previewKey: r.preview_key as string, svgKey: r.svg_key as string | null,
    pdfKey: r.pdf_key as string | null, createdAt: r.created_at as Date, number: r.sent_number as number | null,
    review: r.sent_at === null ? null : {
      sentAt: r.sent_at as Date, rules: resolve(r.rules), limitMs: r.limit_ms as number, deadline: r.deadline as Date | null,
      leftMs: r.left_ms as number | null, paused: r.paused as Review['paused'], openedAt: r.opened_at as Date | null, extended: r.extended as boolean,
      decision: r.decision as Review['decision'], decidedAt: r.decided_at as Date | null, decidedBy: r.decided_by as Who | null,
    },
  };
}

export async function readOrder(db: Database, id: string): Promise<Order | null> {
  if (!/^\d{1,18}$/.test(id)) return null;
  const { rows } = await db.query(`${ORDER} where o.id = $1`, [id]);
  return (rows[0] as unknown as Order | undefined) ?? null;
}

export async function readDesigns(db: Database, orderId: string): Promise<Design[]> {
  return (await db.query(`${DESIGN} where order_id = $1 order by id desc`, [orderId])).rows.map(toDesign);
}

export async function readComments(db: Database, orderId: string): Promise<Comment[]> {
  const { rows } = await db.query(
    `select c.id::text, d.sent_number as number, c.author, c.kind, c.body, c.created_at as "createdAt", c.read_at as "readAt"
     from comments c left join designs d on d.id = c.design_id where c.order_id = $1 order by c.id`, [orderId]);
  return rows as unknown as Comment[];
}

export async function readEvents(db: Database, orderId: string): Promise<OrderEvent[]> {
  const { rows } = await db.query(
    `select e.kind, e.who, e.detail, d.sent_number as number, e.at
     from events e left join designs d on d.id = e.design_id where e.order_id = $1 order by e.id desc`, [orderId]);
  return rows as unknown as OrderEvent[];
}

export async function shopSettings(db: Database): Promise<Changes> {
  return ((await db.query('select data from settings')).rows[0]?.data ?? {}) as Changes;
}

export async function orderSettings(db: Database, orderId: string): Promise<Settings> {
  const { rows } = await db.query(
    'select o.settings, p.settings as product from orders o left join products p on p.id = o.product_id where o.id = $1', [orderId]);
  return resolve(await shopSettings(db), rows[0]?.product, rows[0]?.settings);
}

/* ---------- the current version, locked ---------- */

const latest = (designs: Design[]) => designs.filter(d => d.number !== null).sort((a, b) => b.number! - a.number!)[0] ?? null;
export const currentDesign = latest;

async function event(t: Database, orderId: string, designId: string | null, kind: string, who: Who, at: Date, detail = '') {
  await t.query('insert into events (order_id, design_id, kind, who, detail, at) values ($1, $2, $3, $4, $5, $6)',
    [orderId, designId, kind, who, detail, at]);
}

async function saveReview(t: Database, designId: string, v: Review) {
  await t.query(
    `update designs set rules = $2, limit_ms = $3, deadline = $4, left_ms = $5, paused = $6, opened_at = $7, extended = $8,
       decision = $9, decided_at = $10, decided_by = $11 where id = $1`,
    [designId, JSON.stringify(v.rules), Math.round(v.limitMs), v.deadline, v.leftMs === null ? null : Math.round(v.leftMs), v.paused,
      v.openedAt, v.extended, v.decision, v.decidedAt, v.decidedBy]);
}

interface Current { design: Design; review: Review; now: Date }

async function lock(t: Database, orderId: string, clock: Clock): Promise<{ now: Date; current: Current | null }> {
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

/* ---------- what the customer does ---------- */

// "designId" is the version on their screen. If a newer one was sent meanwhile, nothing happens.
async function customerActs(t: Database, orderId: string, designId: string, clock: Clock): Promise<Current> {
  const { current } = await lock(t, orderId, clock);
  if (!current || current.design.id !== designId) throw new Refused('There is a newer version. Please look at it first.');
  return current;
}

async function addComment(t: Database, orderId: string, designId: string | null, author: 'customer' | 'owner', kind: 'comment' | 'change', body: string, now: Date) {
  const text = body.replaceAll('\r\n', '\n').trim();
  if (!text) throw new Refused('Please write a comment first.');
  if (text.length > 4000) throw new Refused('Please keep it under 4000 characters.');
  const { rows } = await t.query('select count(*)::int as n from comments where order_id = $1', [orderId]);
  if ((rows[0]!.n as number) >= 500) throw new Refused('There are too many comments on this order.');
  await t.query('insert into comments (order_id, design_id, author, kind, body, created_at) values ($1, $2, $3, $4, $5, $6)',
    [orderId, designId, author, kind, text, now]);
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
  if (review.decision === 'approved' && !review.rules.lateComments) throw new Refused('Comments are closed for this design.');
  await addComment(t, orderId, design.id, 'customer', 'comment', body, now);
  await saveReview(t, design.id, rules.comment(review, now));
}

export async function changesAsked(db: Database, orderId: string): Promise<number> {
  const { rows } = await db.query("select count(*)::int as n from comments where order_id = $1 and kind = 'change'", [orderId]);
  return rows[0]!.n as number;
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

/* ---------- what the owner does ---------- */

export interface OrderInput {
  productId: string | null;
  customerName: string;
  item: string;
  personalization: string;
  note: string;
}

function checkedOrder(input: OrderInput): OrderInput {
  const customerName = input.customerName.trim();
  if (!customerName) throw new Refused('Enter the customer’s name.');
  const cut = (text: string, max: number) => text.replaceAll('\r\n', '\n').trim().slice(0, max);
  return {
    productId: input.productId && /^\d{1,18}$/.test(input.productId) ? input.productId : null, customerName: customerName.slice(0, 200),
    item: cut(input.item, 300), personalization: cut(input.personalization, 8000), note: cut(input.note, 8000),
  };
}

export async function createOrder(t: Database, secret: string, input: OrderInput,
  etsy?: { receiptId: string; transactionId: string; quantity: number; createdAt: Date }): Promise<string | null> {
  const o = checkedOrder(input);
  const code = newCode();
  const { rows } = await t.query(
    `insert into orders (product_id, customer_name, item, personalization, note, code_hash, code_sealed, source, etsy_receipt_id, etsy_transaction_id, quantity, created_at)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, coalesce($12, now()))
     on conflict (etsy_transaction_id) do nothing returning id::text`,
    [o.productId, o.customerName, o.item, o.personalization, o.note, codeHash(secret, code), seal(secret, 'code', code),
      etsy ? 'etsy' : 'manual', etsy?.receiptId ?? null, etsy?.transactionId ?? null, etsy?.quantity ?? 1, etsy?.createdAt ?? null]);
  return (rows[0]?.id as string | undefined) ?? null; // null: this Etsy item is already here
}

export async function updateOrder(t: Database, id: string, input: OrderInput) {
  const o = checkedOrder(input);
  await t.query('update orders set product_id = $2, customer_name = $3, item = $4, personalization = $5, note = $6 where id = $1',
    [id, o.productId, o.customerName, o.item, o.personalization, o.note]);
}

export async function readOrderCode(db: Database, secret: string, id: string): Promise<string | null> {
  const { rows } = await db.query('select code_sealed from orders where id = $1', [id]);
  return rows[0] ? unseal(secret, 'code', rows[0].code_sealed as Uint8Array) : null;
}

// The old code stops working, and everyone who used it is signed out.
export async function replaceCode(t: Database, secret: string, id: string) {
  const code = newCode();
  await t.query('update orders set code_hash = $2, code_sealed = $3 where id = $1', [id, codeHash(secret, code), seal(secret, 'code', code)]);
  await t.query('delete from sessions where order_id = $1', [id]);
}

export interface DesignInput {
  studio: string;
  state: unknown;
  widthMm: number | null;
  heightMm: number | null;
  texts: string[];
  message: string;
  previewKey: string;
  svgKey: string | null;
  pdfKey: string | null;
}

export async function saveDesign(t: Database, orderId: string, d: DesignInput): Promise<string> {
  const { rows } = await t.query(
    `insert into designs (order_id, studio, state, width_mm, height_mm, texts, message, preview_key, svg_key, pdf_key)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) returning id::text`,
    [orderId, d.studio, d.state == null ? null : JSON.stringify(d.state), d.widthMm, d.heightMm, d.texts, d.message.trim().slice(0, 4000), d.previewKey, d.svgKey, d.pdfKey]);
  return rows[0]!.id as string;
}

// Starts the customer's time. The rules of this moment are kept with the version.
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
  await event(t, orderId, designId, 'sent', 'owner', now);
}

// The deadline a version would get if it were sent now, for the message to copy.
export async function reviewIfSent(db: Database, orderId: string, now: Date): Promise<{ review: Review; number: number }> {
  const before = latest(await readDesigns(db, orderId));
  return { review: rules.send(await orderSettings(db, orderId), now, before?.review ?? null), number: (before?.number ?? 0) + 1 };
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

export async function markRead(db: Database, orderId: string) {
  await db.query("update comments set read_at = now() where order_id = $1 and author = 'customer' and read_at is null", [orderId]);
}

export async function setStep(t: Database, orderId: string, step: string | null, clock: Clock = realTime) {
  const { now, current } = await lock(t, orderId, clock);
  if (step !== null && current?.review.decision !== 'approved') throw new Refused('The design is not approved yet.');
  await t.query('update orders set step = $2 where id = $1', [orderId, step]);
  await event(t, orderId, current?.design.id ?? null, 'step', 'owner', now, step ?? 'none');
}

export async function deleteOrder(t: Database, orderId: string) {
  await t.query('delete from orders where id = $1', [orderId]);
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
    const next = { ...review, rules: today };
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

/* ---------- the list ---------- */

export interface ListedOrder extends Order {
  review: Review | null;
  number: number | null;
  draft: boolean; // a newer design has not been sent
  unread: number;
  pictureOf: string | null; // the newest design, sent or not
}

export async function listOrders(db: Database): Promise<ListedOrder[]> {
  const [orders, designs, unread, drafts] = [
    await db.query(`${ORDER} order by o.created_at desc, o.id desc`),
    await db.query(`${DESIGN} d where sent_number is not null and not exists (select 1 from designs n where n.order_id = d.order_id and n.sent_number > d.sent_number)`),
    await db.query("select order_id::text as id, count(*)::int as n from comments where author = 'customer' and read_at is null group by order_id"),
    await db.query('select order_id::text as id, max(id)::text as newest, max(id) > coalesce(max(id) filter (where sent_number is not null), 0) as draft from designs group by order_id'),
  ];
  const sent = new Map(designs.rows.map(r => [r.order_id as string, toDesign(r)]));
  const news = new Map(unread.rows.map(r => [r.id as string, r.n as number]));
  const newest = new Map(drafts.rows.map(r => [r.id as string, r as { newest: string; draft: boolean }]));
  return (orders.rows as unknown as Order[]).map(o => {
    const d = sent.get(o.id);
    return { ...o, review: d?.review ?? null, number: d?.number ?? null, pictureOf: newest.get(o.id)?.newest ?? null, draft: newest.get(o.id)?.draft ?? false, unread: news.get(o.id) ?? 0 };
  });
}
