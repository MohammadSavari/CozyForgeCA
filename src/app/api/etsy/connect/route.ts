import { cookies } from 'next/headers';
import { authSecret } from '@/core/env';
import { seal } from '@/core/secrets';
import { isOwner } from '@/features/access/session';
import { ETSY_COOKIE, etsyRedirect } from '@/features/etsy/address';
import { etsyApp, startConnect } from '@/features/etsy/etsy';

export async function GET() {
  const app = etsyApp();
  if (!(await isOwner()) || !app) return new Response(null, { status: 303, headers: { Location: '/admin/settings' } });
  const { url, verifier, state } = startConnect(app, etsyRedirect());
  (await cookies()).set(ETSY_COOKIE, seal(authSecret(), 'etsy-connect', JSON.stringify({ verifier, state })).toString('base64url'),
    { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: 600 });
  return new Response(null, { status: 303, headers: { Location: url } });
}
