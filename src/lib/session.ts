import 'server-only';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { setting } from '../../db/connect.mts';
import { endSession, findSession } from './accounts.ts';
import { CUSTOMER_COOKIE, OWNER_COOKIE } from './cookie.ts';
import { db } from './db.ts';
import { currentDesign, readDesigns, shopSettings } from './orders.ts';
import { codeWorks } from './rules.ts';
import { resolve } from './settings.ts';

export const authSecret = () => {
  const secret = setting('AUTH_SECRET');
  if (secret.length < 32) throw new Error('AUTH_SECRET must have at least 32 characters');
  return secret;
};

// The shop's own settings, read once per request.
export const shop = cache(async () => resolve(await shopSettings(db())));

export const orderStillOpen = async (orderId: string) =>
  codeWorks(currentDesign(await readDesigns(db(), orderId))?.review ?? null, new Date());

const codeOf = (cookie: string) => (cookie === OWNER_COOKIE ? setting('ADMIN_CODE') : '');
const visitor = async (cookie: string) => {
  const token = (await cookies()).get(cookie)?.value;
  return token ? findSession(db(), authSecret(), token, codeOf(cookie)) : null;
};

export const isOwner = cache(async () => (await visitor(OWNER_COOKIE))?.owner === true);

// The order this customer may see, or null. Always from the session, never from the request.
export const customerOrder = cache(async (): Promise<string | null> => {
  const who = await visitor(CUSTOMER_COOKIE);
  return who && !who.owner && (await orderStillOpen(who.orderId)) ? who.orderId : null;
});

// Every page and action for the owner must call the first, and for the customer the second.
export async function requireOwner() {
  if (!(await isOwner())) redirect('/admin/sign-in');
}
export async function requireCustomer(): Promise<string> {
  return (await customerOrder()) ?? redirect('/');
}

// For addresses called by scripts: also refuses calls started by another website.
export async function ownerCall(): Promise<Response | null> {
  const site = (await headers()).get('sec-fetch-site');
  if (site && site !== 'same-origin') return Response.json({ error: 'Not allowed' }, { status: 403 });
  return (await isOwner()) ? null : Response.json({ error: 'Please sign in again.' }, { status: 401 });
}

export async function startSession(cookie: string, token: string, days: number) {
  (await cookies()).set(cookie, token, {
    httpOnly: true, secure: true, sameSite: 'lax', path: '/',
    maxAge: days * 24 * 60 * 60, // the database decides when it really ends
  });
}

export async function stopSession(cookie: string) {
  const jar = await cookies();
  const token = jar.get(cookie)?.value;
  if (token) await endSession(db(), authSecret(), token, codeOf(cookie));
  jar.delete({ name: cookie, path: '/', secure: true });
}

// Set by Railway to the visitor's own address.
export const networkAddress = async () => (await headers()).get('x-real-ip') ?? 'unknown';
