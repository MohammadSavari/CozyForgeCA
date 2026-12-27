import { cookies } from 'next/headers';
import { unseal } from '@/lib/accounts';
import { transaction } from '@/lib/db';
import { etsyApp, finishConnect } from '@/lib/etsy';
import { authSecret, isOwner } from '@/lib/session';
import { ETSY_COOKIE, etsyRedirect } from '@/lib/site';

// Etsy sends the owner back here with a code that is exchanged for access.
export async function GET(request: Request) {
  const to = (said: string) => new Response(null, { status: 303, headers: { Location: `/admin/settings?etsy=${said}#etsy` } });
  const app = etsyApp();
  if (!(await isOwner()) || !app) return to('failed');
  const jar = await cookies();
  const sealed = jar.get(ETSY_COOKIE)?.value;
  jar.delete({ name: ETSY_COOKIE, path: '/', secure: true });
  const saved = sealed ? unseal(authSecret(), 'etsy-connect', Buffer.from(sealed, 'base64url')) : null;
  const query = new URL(request.url).searchParams;
  const code = query.get('code');
  if (!saved || !code) return to('failed');
  const { verifier, state } = JSON.parse(saved) as { verifier: string; state: string };
  if (query.get('state') !== state) return to('failed');
  try {
    await finishConnect(transaction, authSecret(), app, code, verifier, etsyRedirect());
  } catch (error) {
    console.error('Etsy was not connected:', error instanceof Error ? error.message : 'unknown error');
    return to('failed');
  }
  return to('connected');
}
