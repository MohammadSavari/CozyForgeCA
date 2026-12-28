import { createHash, randomBytes } from 'node:crypto';
import type { Database } from '../../core/db.ts';
import { seal, unseal } from '../../core/secrets.ts';
import { createOrder } from '../orders/manage.ts';
import { readProducts } from '../products/products.ts';

// Reads paid orders from Etsy, and nothing else: the only permissions asked for are to read
// sales and the shop's number. Checked against Etsy's API description in December 2026.
// Etsy's API cannot send messages to buyers. No Next.js here, so it can be tested.

const API = 'https://openapi.etsy.com/v3';
const SCOPES = 'transactions_r shops_r';
const DAY = 24 * 60 * 60 * 1000;
const FIRST_SYNC = 30 * DAY; // how far back the first sync looks

export interface EtsyApp { key: string; secret: string }
export interface Tokens { access: string; refresh: string; expires: number }
export type Fetch = typeof fetch;
// Runs a task in a transaction of its own.
export type Run = <T>(task: (t: Database) => Promise<T>) => Promise<T>;

export function etsyApp(): EtsyApp | null {
  const key = process.env.ETSY_API_KEY?.trim(), secret = process.env.ETSY_SHARED_SECRET?.trim();
  return key && secret ? { key, secret } : null;
}

/* ---------- connecting ---------- */

export function startConnect(app: EtsyApp, redirect: string) {
  const verifier = randomBytes(48).toString('base64url'), state = randomBytes(24).toString('base64url');
  const url = new URL('https://www.etsy.com/oauth/connect');
  url.search = new URLSearchParams({
    response_type: 'code', client_id: app.key, redirect_uri: redirect, scope: SCOPES, state,
    code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256',
  }).toString();
  return { url: url.href, verifier, state };
}

async function token(values: Record<string, string>, call: Fetch): Promise<Tokens> {
  const response = await call(`${API}/public/oauth/token`, {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(values), signal: AbortSignal.timeout(30_000),
  });
  // The answer is not repeated, because it could contain a token.
  if (!response.ok) throw new Error(`Etsy refused the connection (${response.status}). Connect the shop again.`);
  const t = await response.json() as { access_token: string; refresh_token: string; expires_in: number };
  return { access: t.access_token, refresh: t.refresh_token, expires: Date.now() + t.expires_in * 1000 };
}

async function get<T>(app: EtsyApp, access: string, path: string, call: Fetch): Promise<T> {
  for (let tries = 1; ; tries++) {
    const response = await call(`${API}/application${path}`, {
      headers: { 'x-api-key': `${app.key}:${app.secret}`, Authorization: `Bearer ${access}` }, signal: AbortSignal.timeout(30_000),
    });
    if (response.ok) return await response.json() as T;
    if ((response.status !== 429 && response.status < 500) || tries === 3) throw new Error(`Etsy answered ${response.status}.`);
    await new Promise(resolve => setTimeout(resolve, Math.min(20, Number(response.headers.get('retry-after')) || tries * 2) * 1000));
  }
}

export async function finishConnect(run: Run, secret: string, app: EtsyApp, code: string, verifier: string, redirect: string, call: Fetch = fetch) {
  const tokens = await token({ grant_type: 'authorization_code', client_id: app.key, redirect_uri: redirect, code, code_verifier: verifier }, call);
  const me = await get<{ shop_id?: number }>(app, tokens.access, '/users/me', call);
  if (!me.shop_id) throw new Error('This Etsy account has no shop.');
  const shop = await get<{ shop_name?: string }>(app, tokens.access, `/shops/${me.shop_id}`, call);
  await run(t => t.query(
    `insert into etsy_connection (shop_id, shop_name, tokens_sealed, sync_from) values ($1, $2, $3, $4)
     on conflict (only_row) do update set shop_id = excluded.shop_id, shop_name = excluded.shop_name, tokens_sealed = excluded.tokens_sealed, problem = null`,
    [String(me.shop_id), shop.shop_name ?? '', seal(secret, 'etsy', JSON.stringify(tokens)), new Date(Date.now() - FIRST_SYNC)]));
}

export interface Connection { shopName: string; syncedAt: Date | null; problem: string | null }
export async function readConnection(db: Database): Promise<Connection | null> {
  const { rows } = await db.query('select shop_name as "shopName", synced_at as "syncedAt", problem from etsy_connection');
  return (rows[0] as unknown as Connection | undefined) ?? null;
}

export const disconnectShop = (db: Database) => db.query('delete from etsy_connection');

/* ---------- reading orders ---------- */

export interface Receipt {
  receipt_id: number;
  name: string | null;
  status: string;
  is_paid: boolean;
  create_timestamp: number;
  message_from_buyer: string | null;
  transactions: {
    transaction_id: number; title: string | null; quantity: number; listing_id: number | null; is_digital: boolean;
    variations: { formatted_name: string | null; formatted_value: string | null; question_id?: number | null; mime_type?: string | null }[];
  }[];
}

// The customer's answers and choices, one per line.
export function personalizationOf(item: Receipt['transactions'][number], message: string | null): string {
  const lines = item.variations.map(v => {
    const value = v.mime_type ? 'a file was uploaded: open the order on Etsy to see it' : v.formatted_value?.trim();
    // Etsy's own name for a single personalization box says nothing, so its text stands alone.
    return !value ? '' : !v.formatted_name || /^personali[sz]ation$/i.test(v.formatted_name.trim()) ? value : `${v.formatted_name.trim()}: ${value}`;
  }).filter(Boolean);
  if (message?.trim()) lines.push(`Message with the order:\n${message.trim()}`);
  return lines.join('\n');
}

// Adds each item sold as an order. Items that are already here are left alone. Addresses are not kept.
export async function importReceipts(t: Database, secret: string, receipts: Receipt[]): Promise<number> {
  const products = await readProducts(t);
  let added = 0;
  for (const receipt of receipts) {
    if (!receipt.is_paid || /cancel|refund/i.test(receipt.status)) continue;
    for (const item of receipt.transactions) {
      if (item.is_digital) continue;
      const id = await createOrder(t, secret, {
        productId: products.find(p => p.listings.includes(String(item.listing_id)))?.id ?? null,
        customerName: receipt.name?.trim() || `Etsy ${receipt.receipt_id}`, item: item.title ?? '',
        personalization: personalizationOf(item, receipt.message_from_buyer), note: '',
      }, { receiptId: String(receipt.receipt_id), transactionId: String(item.transaction_id), quantity: item.quantity, createdAt: new Date(receipt.create_timestamp * 1000) });
      if (id) added++;
    }
  }
  return added;
}

export async function sync(run: Run, secret: string, app: EtsyApp, call: Fetch = fetch): Promise<number> {
  const started = new Date();
  try {
    // Each refresh replaces the token, so only one sync at a time may do it, and it is saved at once.
    const { shop, access, since } = await run(async t => {
      const { rows } = await t.query('select shop_id, tokens_sealed, synced_at, sync_from from etsy_connection for update');
      const row = rows[0] as { shop_id: string; tokens_sealed: Uint8Array; synced_at: Date | null; sync_from: Date } | undefined;
      if (!row) throw new Error('No Etsy shop is connected.');
      const saved = unseal(secret, 'etsy', row.tokens_sealed);
      if (!saved) throw new Error('AUTH_SECRET has changed. Connect the shop again.');
      let tokens = JSON.parse(saved) as Tokens;
      if (tokens.expires < Date.now() + 5 * 60_000) {
        tokens = await token({ grant_type: 'refresh_token', client_id: app.key, refresh_token: tokens.refresh }, call);
        await t.query('update etsy_connection set tokens_sealed = $1', [seal(secret, 'etsy', JSON.stringify(tokens))]);
      }
      // A day of overlap, for orders that were paid late.
      return { shop: row.shop_id, access: tokens.access, since: row.synced_at ? new Date(row.synced_at.getTime() - DAY) : row.sync_from };
    });

    let added = 0;
    for (let offset = 0; ; offset += 100) {
      const query = new URLSearchParams({
        was_paid: 'true', was_shipped: 'false', min_last_modified: String(Math.floor(since.getTime() / 1000)), limit: '100', offset: String(offset),
        sort_on: 'created', sort_order: 'asc',
      });
      const page = await get<{ results: Receipt[] }>(app, access, `/shops/${shop}/receipts?${query}`, call);
      added += await run(t => importReceipts(t, secret, page.results));
      if (page.results.length < 100) break;
    }
    await run(t => t.query('update etsy_connection set synced_at = $1, problem = null', [started]));
    return added;
  } catch (error) {
    const problem = error instanceof Error ? error.message.slice(0, 300) : 'Unknown problem';
    await run(t => t.query('update etsy_connection set problem = $1', [problem])).catch(() => {});
    throw error;
  }
}
