import type { Database } from '../../core/db.ts';
import { Refused } from '../../core/refused.ts';
import type { Changes, Group } from './field-types.ts';
import { FIELDS, type Key } from './fields.ts';

// Where settings are kept. No Next.js here, so it can be tested.

export type Level = 'shop' | 'product' | 'order';
const PLACES = {
  shop: { table: 'settings', column: 'data' }, product: { table: 'products', column: 'settings' }, order: { table: 'orders', column: 'settings' },
} as const;

export async function shopSettings(db: Database): Promise<Changes> {
  return ((await db.query('select data from settings')).rows[0]?.data ?? {}) as Changes;
}

// Replaces the settings of these groups. The others, and the logo, stay as they are.
export async function storeSettings(t: Database, level: Level, id: string, groups: Group[], changes: Changes) {
  const { table, column } = PLACES[level];
  const one = level === 'shop' ? [] : [id];
  if (level === 'shop') await t.query('insert into settings default values on conflict do nothing');
  const { rows } = await t.query(`select ${column} as data from ${table} ${one.length ? 'where id = $1' : ''} for update`, one);
  if (!rows.length) throw new Refused('This no longer exists.');
  const kept = Object.fromEntries(Object.entries(rows[0]!.data as object)
    .filter(([key]) => !Object.hasOwn(FIELDS, key) || !groups.includes(FIELDS[key as Key].group)));
  await t.query(`update ${table} set ${column} = $1 ${one.length ? 'where id = $2' : ''}`, [JSON.stringify({ ...kept, ...changes }), ...one]);
}

// The order of the templates, beside the settings like the logo.
export async function storeExamples(db: Database, arranged: { order: string[]; hidden: string[] }) {
  await db.query(
    `insert into settings (data) values (jsonb_build_object('_examples', $1::jsonb))
     on conflict (only_row) do update set data = settings.data || jsonb_build_object('_examples', $1::jsonb)`, [JSON.stringify(arranged)]);
}

// What visitors may use: names of design pages, and "shop". Nothing is open until the owner opens it.
export const readOpen = (stored: Changes): string[] => (Array.isArray(stored._open) ? stored._open.filter(x => typeof x === 'string') : []);
export async function storeOpen(db: Database, open: string[]) {
  await db.query(
    `insert into settings (data) values (jsonb_build_object('_open', $1::jsonb))
     on conflict (only_row) do update set data = settings.data || jsonb_build_object('_open', $1::jsonb)`, [JSON.stringify(open)]);
}

// The logo is a file, so it is kept beside the settings rather than as one of them.
export async function logoKey(db: Database): Promise<string | null> {
  const key = (await shopSettings(db))._logo;
  return typeof key === 'string' ? key : null;
}

export async function storeLogo(db: Database, key: string | null) {
  await db.query(
    `insert into settings (data) values (jsonb_strip_nulls(jsonb_build_object('_logo', $1::text)))
     on conflict (only_row) do update set data = jsonb_strip_nulls(settings.data || jsonb_build_object('_logo', $1::text))`, [key]);
}
