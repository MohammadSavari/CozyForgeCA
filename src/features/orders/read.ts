import type { Database } from '../../core/db.ts';
import type { Settings } from '../settings/fields.ts';
import { resolve } from '../settings/settings.ts';
import { shopSettings } from '../settings/store.ts';
import { currentDesign, DESIGN_IN_LIST, readDesigns, toDesign } from './designs.ts';
import * as rules from './rules.ts';
import type { Review } from './rules.ts';
import type { Comment, Order, OrderEvent } from './types.ts';

// Reading orders and what belongs to them. Nothing here changes anything.

const ORDER = `select o.id::text, o.product_id::text as "productId", p.name as "productName", o.source, o.etsy_receipt_id as "receiptId",
  o.quantity, o.customer_name as "customerName", o.item, o.personalization, o.note, o.contact, o.settings, o.step, o.created_at as "createdAt"
  from orders o left join products p on p.id = o.product_id`;

export async function readOrder(db: Database, id: string): Promise<Order | null> {
  if (!/^\d{1,18}$/.test(id)) return null;
  const { rows } = await db.query(`${ORDER} where o.id = $1`, [id]);
  return (rows[0] as unknown as Order | undefined) ?? null;
}

// A design that the buyer made on the website, to start from.
export async function readDrawn(db: Database, id: string): Promise<{ studio: string; state: unknown } | null> {
  const { rows } = await db.query('select drawn from orders where id = $1', [id]);
  return (rows[0]?.drawn as { studio: string; state: unknown } | null | undefined) ?? null;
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

export async function changesAsked(db: Database, orderId: string): Promise<number> {
  const { rows } = await db.query("select count(*)::int as n from comments where order_id = $1 and kind = 'change'", [orderId]);
  return rows[0]!.n as number;
}

export async function orderSettings(db: Database, orderId: string): Promise<Settings> {
  const { rows } = await db.query(
    'select o.settings, p.settings as product from orders o left join products p on p.id = o.product_id where o.id = $1', [orderId]);
  return resolve(await shopSettings(db), rows[0]?.product, rows[0]?.settings);
}

// The deadline a version would get if it were sent now, for the message to copy.
export async function reviewIfSent(db: Database, orderId: string, now: Date): Promise<{ review: Review; number: number }> {
  const before = currentDesign(await readDesigns(db, orderId));
  return { review: rules.send(await orderSettings(db, orderId), now, before?.review ?? null), number: (before?.number ?? 0) + 1 };
}

export interface ListedOrder extends Order {
  review: Review | null;
  number: number | null;
  draft: boolean; // a newer design has not been sent
  unread: number;
  pictureOf: string | null; // the newest design, sent or not
}

export async function listOrders(db: Database): Promise<ListedOrder[]> {
  const [orders, designs, unread, drafts] = await Promise.all([
    db.query(`${ORDER} order by o.created_at desc, o.id desc`),
    db.query(`${DESIGN_IN_LIST} d where sent_number is not null and not exists (select 1 from designs n where n.order_id = d.order_id and n.sent_number > d.sent_number)`),
    db.query("select order_id::text as id, count(*)::int as n from comments where author = 'customer' and read_at is null group by order_id"),
    db.query('select order_id::text as id, max(id)::text as newest, max(id) > coalesce(max(id) filter (where sent_number is not null), 0) as draft from designs group by order_id'),
  ]);
  const sent = new Map(designs.rows.map(r => [r.order_id as string, toDesign(r)]));
  const news = new Map(unread.rows.map(r => [r.id as string, r.n as number]));
  const newest = new Map(drafts.rows.map(r => [r.id as string, r as { newest: string; draft: boolean }]));
  return (orders.rows as unknown as Order[]).map(o => {
    const d = sent.get(o.id);
    return { ...o, review: d?.review ?? null, number: d?.number ?? null, pictureOf: newest.get(o.id)?.newest ?? null, draft: newest.get(o.id)?.draft ?? false, unread: news.get(o.id) ?? 0 };
  });
}
