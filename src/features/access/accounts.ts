import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { Database } from '../../core/db.ts';
import { hash } from '../../core/secrets.ts';
import { codeHash, readCode } from '../orders/codes.ts';
import { logIn } from './logins.ts';

// Signing in, sessions and who may enter. No Next.js here, so it can be tested.

const MIN_ADMIN_CODE = 16;
const PER_NETWORK_AN_HOUR = 10;
// Only for customers, and high, so that nobody can lock everyone out with a few networks.
// A code has 50 bits: even this many guesses are hopeless.
const TOTAL_AN_HOUR = 50_000;

export type Visitor = { owner: true } | { owner: false; orderId: string };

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

export const endOwnerSessions = (db: Database) => db.query('delete from sessions where is_owner');
