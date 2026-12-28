import type { Database } from '../../core/db.ts';
import type { Changes } from '../settings/field-types.ts';

export interface Product {
  id: string;
  name: string;
  studio: string;
  options: Record<string, string>;
  settings: Changes;
  listings: string[];
  hidden: boolean;
}

export async function readProducts(db: Database): Promise<Product[]> {
  const { rows } = await db.query(
    'select id::text, name, studio, options, settings, etsy_listing_ids as listings, hidden from products order by position, id');
  return rows as unknown as Product[];
}

export type ProductInput = Omit<Product, 'id' | 'settings'>;

export async function saveProduct(db: Database, id: string | null, p: ProductInput) {
  const values = [p.name, p.studio, JSON.stringify(p.options), p.listings, p.hidden];
  if (id) await db.query('update products set name = $1, studio = $2, options = $3, etsy_listing_ids = $4, hidden = $5 where id = $6', [...values, id]);
  else await db.query('insert into products (name, studio, options, etsy_listing_ids, hidden, position) select $1, $2, $3, $4, $5, coalesce(max(position), 0) + 1 from products', values);
}

export const deleteProduct = (db: Database, id: string) => db.query('delete from products where id = $1', [id]);
