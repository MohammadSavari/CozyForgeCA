import type { Database } from '../../core/db.ts';

// Who came when.

export interface Login { orderId: string | null; name: string | null; kind: 'sign-in' | 'visit'; at: Date }

// Kept for a year. No network address is saved.
export async function logIn(db: Database, orderId: string | null, kind: Login['kind']) {
  await db.query("delete from logins where at < now() - interval '1 year'");
  await db.query('insert into logins (order_id, kind) values ($1, $2)', [orderId, kind]);
}

// A customer stays signed in for weeks, so coming back also counts, once in half an hour.
export async function logVisit(db: Database, orderId: string) {
  const { rows } = await db.query("select 1 from logins where order_id = $1 and at > now() - interval '30 minutes' limit 1", [orderId]);
  if (!rows.length) await logIn(db, orderId, 'visit');
}

export async function readLogins(db: Database, limit: number, orderId?: string): Promise<Login[]> {
  const { rows } = await db.query(
    `select l.order_id::text as "orderId", o.customer_name as name, l.kind, l.at from logins l left join orders o on o.id = l.order_id
     where $2::bigint is null or l.order_id = $2 order by l.at desc, l.id desc limit $1`, [limit, orderId ?? null]);
  return rows as unknown as Login[];
}
