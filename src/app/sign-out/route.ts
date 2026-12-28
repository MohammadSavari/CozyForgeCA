
import { CUSTOMER_COOKIE, OWNER_COOKIE } from '@/features/access/cookies';
import { stopSession } from '@/features/access/session';

// An ordinary form post rather than a server action: the full page load clears the
// pages the browser holds in memory, so the back button shows nothing private.
export async function POST(request: Request) {
  if (![null, 'same-origin'].includes(request.headers.get('sec-fetch-site'))) return new Response(null, { status: 403 });
  const owner = new URL(request.url).searchParams.get('who') === 'owner';
  await stopSession(owner ? OWNER_COOKIE : CUSTOMER_COOKIE);
  return new Response(null, { status: 303, headers: { Location: owner ? '/admin/sign-in' : '/' } });
}
