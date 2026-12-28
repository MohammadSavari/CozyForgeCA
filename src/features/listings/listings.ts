import type { Database } from '../../core/db.ts';

// What the shop page offers. No Next.js here, so it can be tested.

export interface Listing {
  id: string;
  productId: string | null;
  studio: string | null; // of its lamp type
  title: string;
  priceCents: number;
  description: string;
  highlights: string[];
  ask: string;
  photos: string[];
  active: boolean;
}
export type ListingInput = Omit<Listing, 'id' | 'studio'>;

const LISTING = `select l.id::text, l.product_id::text as "productId", p.studio, l.title, l.price_cents as "priceCents", l.description, l.highlights, l.ask, l.photos, l.active
  from listings l left join products p on p.id = l.product_id`;

export async function readListings(db: Database): Promise<Listing[]> {
  return (await db.query(`${LISTING} order by l.position, l.id`)).rows as unknown as Listing[];
}

export async function readListing(db: Database, id: string): Promise<Listing | null> {
  if (!/^\d{1,18}$/.test(id)) return null;
  return ((await db.query(`${LISTING} where l.id = $1`, [id])).rows[0] as unknown as Listing | undefined) ?? null;
}

// Returns the number of the listing, also of a new one.
export async function saveListing(db: Database, id: string | null, l: ListingInput): Promise<string | null> {
  const values = [l.productId, l.title, l.priceCents, l.description, l.highlights, l.ask, l.photos, l.active];
  const { rows } = id
    ? await db.query('update listings set product_id = $1, title = $2, price_cents = $3, description = $4, highlights = $5, ask = $6, photos = $7, active = $8 where id = $9 returning id::text', [...values, id])
    : await db.query(`insert into listings (product_id, title, price_cents, description, highlights, ask, photos, active, position)
        select $1::bigint, $2, $3::int, $4, $5::text[], $6, $7::text[], $8::boolean, coalesce(max(position), 0) + 1 from listings returning id::text`, values);
  return (rows[0]?.id as string | undefined) ?? null;
}

export const showListing = (db: Database, id: string, active: boolean) => db.query('update listings set active = $2 where id = $1', [id, active]);
export const deleteListing = (db: Database, id: string) => db.query('delete from listings where id = $1', [id]);

// "35", "35.5" or "35,50" as cents, or null.
export function readPrice(text: string): number | null {
  const m = /^\s*\$?\s*(\d{1,6})(?:[.,](\d{1,2}))?\s*$/.exec(text);
  return m ? Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0')) : null;
}
export const priceText = (cents: number, currency: string) => `$${Math.floor(cents / 100).toLocaleString('en-CA')}.${String(cents % 100).padStart(2, '0')} ${currency}`;
