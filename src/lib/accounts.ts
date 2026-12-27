import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import type { Database } from '../../db/migrations.mts';

// Rules for codes, sessions and who may enter. No Next.js here, so it can be tested.

const MIN_ADMIN_CODE = 16;
const PER_NETWORK_AN_HOUR = 10;
const TOTAL_AN_HOUR = 1000; // a code has 50 bits, so this many guesses are hopeless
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

// Must run in a transaction. Counts a wrong code, or says that there were too many.
async function limited(db: Database, network: Buffer): Promise<boolean> {
  await db.query('select pg_advisory_xact_lock(4022)'); // one at a time, so the limits hold
  await db.query("delete from attempts where at < now() - interval '1 hour'");
  const { rows } = await db.query('select count(*)::int as total, (count(*) filter (where network = $1))::int as own from attempts', [network]);
  const n = rows[0] as { total: number; own: number };
  return n.own >= PER_NETWORK_AN_HOUR || n.total >= TOTAL_AN_HOUR;
}

export type SignIn = { token: string; visitor: Visitor } | { problem: 'wrong' | 'limit' };

// Must run in a transaction. "codeWorks" decides whether the order may still be opened.
export async function signIn(db: Database, secret: string, given: string, address: string,
  days: number, codeWorks: (orderId: string) => Promise<boolean>): Promise<SignIn> {
  const network = hash(secret, 'network', address);
  if (await limited(db, network)) return { problem: 'limit' };
  const code = readCode(given);
  const { rows } = code ? await db.query('select id::text from orders where code_hash = $1', [codeHash(secret, code)]) : { rows: [] };
  const orderId = rows[0]?.id as string | undefined;
  if (!orderId || !(await codeWorks(orderId))) {
    await db.query('insert into attempts (network) values ($1)', [network]);
    return { problem: 'wrong' };
  }
  const visitor = { owner: false, orderId } as const;
  return { token: await createSession(db, secret, visitor, days), visitor };
}

export async function signInAsOwner(db: Database, secret: string, adminCode: string, given: string, address: string): Promise<SignIn> {
  if (adminCode.length < MIN_ADMIN_CODE) throw new Error(`ADMIN_CODE must have at least ${MIN_ADMIN_CODE} characters`);
  const network = hash(secret, 'network', address);
  if (await limited(db, network)) return { problem: 'limit' };
  if (!timingSafeEqual(hash(secret, 'admin', adminCode), hash(secret, 'admin', given.trim()))) {
    await db.query('insert into attempts (network) values ($1)', [network]);
    return { problem: 'wrong' };
  }
  return { token: await createSession(db, secret, { owner: true }, 30), visitor: { owner: true } };
}

export async function createSession(db: Database, secret: string, visitor: Visitor, days: number): Promise<string> {
  await db.query('delete from sessions where expires_at < now()');
  const token = randomBytes(32).toString('base64url');
  await db.query(
    "insert into sessions (token_hash, is_owner, order_id, expires_at) values ($1, $2, $3, now() + $4::int * interval '1 day')",
    [hash(secret, 'session', token), visitor.owner, visitor.owner ? null : visitor.orderId, days]);
  return token;
}

export async function findSession(db: Database, secret: string, token: string): Promise<Visitor | null> {
  const { rows } = await db.query(
    'select is_owner, order_id::text from sessions where token_hash = $1 and expires_at > now()', [hash(secret, 'session', token)]);
  const row = rows[0] as { is_owner: boolean; order_id: string } | undefined;
  if (!row) return null;
  return row.is_owner ? { owner: true } : { owner: false, orderId: row.order_id };
}

export async function endSession(db: Database, secret: string, token: string) {
  await db.query('delete from sessions where token_hash = $1', [hash(secret, 'session', token)]);
}
