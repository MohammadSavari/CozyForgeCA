import { NextResponse, type NextRequest } from 'next/server';
import { CUSTOMER_COOKIE, OWNER_COOKIE } from '@/features/access/cookies';

// Turns away visitors without a session cookie. Only a first check: each page still
// verifies the session itself (src/features/access/session.ts).
//
// Next.js needs a few inline scripts. A nonce, new for every request, allows only those.
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const owner = request.cookies.has(OWNER_COOKIE);
  const to = (path: string) => NextResponse.redirect(new URL(path, request.url), 303);
  if (pathname.startsWith('/admin') && pathname !== '/admin/sign-in' && !owner) return to('/admin/sign-in');
  if (pathname.startsWith('/design') && !request.cookies.has(CUSTOMER_COOKIE)) return to('/');

  const dev = process.env.NODE_ENV === 'development';
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  // The design pages are plain web pages shown inside another page, for the owner or for visitors who may try them. They use style
  // attributes, and the map tiles of OpenStreetMap.
  const studio = pathname.startsWith('/studio/');
  const policy = [
    "default-src 'self'",
    studio ? "script-src 'self'" : `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}`,
    `style-src 'self' ${dev || studio ? "'unsafe-inline'" : `'nonce-${nonce}'`}`,
    `img-src 'self' data: blob:${studio ? ' https://tile.openstreetmap.org' : ''}`,
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    `frame-ancestors ${studio ? "'self'" : "'none'"}`,
  ].join('; ');

  // Next.js reads the nonce from the request's policy and adds it to its scripts.
  const headers = new Headers(request.headers);
  headers.set('Content-Security-Policy', policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set('Content-Security-Policy', policy);
  // OpenStreetMap only serves pages that say which site they are.
  response.headers.set('Referrer-Policy', studio ? 'strict-origin-when-cross-origin' : 'same-origin');
  return response;
}

// Calls under /api/ check the session themselves, and may carry large files.
export const config = { matcher: '/((?!_next/static|_next/image|api/|favicon.ico|icon.svg).*)' };
