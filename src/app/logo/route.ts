import { download } from '../../../db/storage.mts';
import { db } from '@/lib/db';
import { typeOf } from '@/lib/files';
import { shopSettings } from '@/lib/orders';

// The shop's logo, which everyone may see.
export async function GET() {
  const key = (await shopSettings(db()))._logo;
  if (typeof key !== 'string') return new Response(null, { status: 404 });
  return new Response(new Uint8Array(await download(key)), { headers: { 'Content-Type': typeOf(key), 'Cache-Control': 'no-cache' } });
}
