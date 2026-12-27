import type { Database } from '../../db/migrations.mts';
import type { Changes } from './settings.ts';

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
