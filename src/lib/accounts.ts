import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import type { Database } from '../../db/migrations.mts';

// Rules for codes, sessions and who may enter. No Next.js here, so it can be tested.

const MIN_ADMIN_CODE = 16;
const PER_NETWORK_AN_HOUR = 10;
// Only for customers, and high, so that nobody can lock everyone out with a few networks.
// A code has 50 bits: even this many guesses are hopeless.
const TOTAL_AN_HOUR = 50_000;
const LETTERS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // without 0, O, 1 and I

export type Visitor = { owner: true } | { owner: false; orderId: string };

// The label keeps hashes made for one purpose from being accepted for another.
export const hash = (secret: string, label: string, value: string) =>
  createHmac('sha256', secret).update(`${label}:${value}`).digest();

/* ---------- encrypted values the owner must be able to read again ---------- */

const sealKey = (secret: string, label: string) => Buffer.from(hkdfSync('sha256', secret, '', `seal:${label}`, 32));

export function seal(secret: string, label: string, value: string): Buffer {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', sealKey(secret, label), iv);
  const body = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]);
}

// Null when AUTH_SECRET has changed since.
export function unseal(secret: string, label: string, sealed: Uint8Array): string | null {
  try {
    const data = Buffer.from(sealed);
    const decipher = createDecipheriv('aes-256-gcm', sealKey(secret, label), data.subarray(0, 12), { authTagLength: 16 });
    decipher.setAuthTag(data.subarray(12, 28));
    return Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}

/* ---------- customer codes ---------- */

export function newCode(): string {
  const all = Array.from({ length: 10 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
  return `${all.slice(0, 5)}-${all.slice(5)}`;
}

// However it was typed or pasted. Null if it cannot be a code.
export function readCode(value: string): string | null {
  const letters = value.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return letters.length === 10 ? `${letters.slice(0, 5)}-${letters.slice(5)}` : null;
}

export const codeHash = (secret: string, code: string) => hash(secret, 'code', code);

/* ---------- signing in ---------- */

// One connection has a whole range of IPv6 addresses, so the first half counts as one network.
export function networkOf(address: string): string {
  const text = address.trim().toLowerCase();
  const v4 = /(?:^|:)(\d{1,3}(?:\.\d{1,3}){3})$/.exec(text)?.[1];
  if (v4) return v4;
  if (!text.includes(':') || !URL.canParse(`http://[${text}]`)) return text;
  const [start = '', end] = new URL(`http://[${text}]`).hostname.slice(1, -1).split('::');
  const first = start.split(':').filter(Boolean), last = (end ?? '').split(':').filter(Boolean);
  const all = end === undefined ? first : [...first, ...Array<string>(8 - first.length - last.length).fill('0'), ...last];
  return `${all.slice(0, 4).join(':')}::/64`;
}

// Must run in a transaction. Counts a wrong code, or says that there were too many.
async function limited(db: Database, network: Buffer, total = Infinity): Promise<boolean> {
  await db.query('select pg_advisory_xact_lock(4022)'); // one at a time, so the limits hold
  await db.query("delete from attempts where at < now() - interval '1 hour'");
  const { rows } = await db.query('select count(*)::int as total, (count(*) filter (where network = $1))::int as own from attempts', [network]);
  const n = rows[0] as { total: number; own: number };
  return n.own >= PER_NETWORK_AN_HOUR || n.total >= total;
}

export type SignIn = { token: string; visitor: Visitor } | { problem: 'wrong' | 'limit' };

// Must run in a transaction. "codeWorks" decides whether the order may still be opened.
export async function signIn(db: Database, secret: string, given: string, address: string,
  days: number, codeWorks: (orderId: string) => Promise<boolean>): Promise<SignIn> {
  const network = hash(secret, 'network', networkOf(address));
  if (await limited(db, network, TOTAL_AN_HOUR)) return { problem: 'limit' };
  const code = readCode(given);
  const { rows } = code ? await db.query('select id::text from orders where code_hash = $1', [codeHash(secret, code)]) : { rows: [] };
  const orderId = rows[0]?.id as string | undefined;
  if (!orderId || !(await codeWorks(orderId))) {
    await db.query('insert into attempts (network) values ($1)', [network]);
    return { problem: 'wrong' };
  }
  const visitor = { owner: false, orderId } as const;
  await logIn(db, orderId, 'sign-in');
  return { token: await createSession(db, secret, visitor, days), visitor };
}

export async function signInAsOwner(db: Database, secret: string, adminCode: string, given: string, address: string): Promise<SignIn> {
  if (adminCode.length < MIN_ADMIN_CODE) throw new Error(`ADMIN_CODE must have at least ${MIN_ADMIN_CODE} characters`);
  const network = hash(secret, 'network', networkOf(address));
  if (await limited(db, network)) return { problem: 'limit' };
  if (!timingSafeEqual(hash(secret, 'admin', adminCode), hash(secret, 'admin', given.trim()))) {
    await db.query('insert into attempts (network) values ($1)', [network]);
    return { problem: 'wrong' };
  }
  await logIn(db, null, 'sign-in');
  return { token: await createSession(db, secret, { owner: true }, 30, adminCode), visitor: { owner: true } };
}

// The owner's sessions are tied to the admin code, so changing it signs out every device.
const sessionHash = (secret: string, token: string, adminCode: string) =>
  hash(secret, adminCode ? `owner-session:${hash(secret, 'admin', adminCode).toString('hex')}` : 'session', token);

export async function createSession(db: Database, secret: string, visitor: Visitor, days: number, adminCode = ''): Promise<string> {
  await db.query('delete from sessions where expires_at < now()');
  const token = randomBytes(32).toString('base64url');
  await db.query(
    "insert into sessions (token_hash, is_owner, order_id, expires_at) values ($1, $2, $3, now() + $4::int * interval '1 day')",
    [sessionHash(secret, token, adminCode), visitor.owner, visitor.owner ? null : visitor.orderId, days]);
  return token;
}

export async function findSession(db: Database, secret: string, token: string, adminCode = ''): Promise<Visitor | null> {
  const { rows } = await db.query(
    'select is_owner, order_id::text from sessions where token_hash = $1 and expires_at > now()', [sessionHash(secret, token, adminCode)]);
  const row = rows[0] as { is_owner: boolean; order_id: string } | undefined;
  if (!row) return null;
  return row.is_owner ? { owner: true } : { owner: false, orderId: row.order_id };
}

export async function endSession(db: Database, secret: string, token: string, adminCode = '') {
  await db.query('delete from sessions where token_hash = $1', [sessionHash(secret, token, adminCode)]);
}

/* ---------- who came when ---------- */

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
