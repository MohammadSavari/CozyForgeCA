import { download } from '../../../db/storage.mts';
import { db } from '@/lib/db';
import { typeOf } from '@/lib/files';
import { shopSettings } from '@/lib/orders';

// Kept in memory, because everyone may ask for it and each download from Backblaze counts.
let kept: { key: string; file: Uint8Array<ArrayBuffer> } | null = null;

// The shop's logo, which everyone may see.
export async function GET() {
  const key = (await shopSettings(db()))._logo;
  if (typeof key !== 'string') return new Response(null, { status: 404 });
  if (kept?.key !== key) kept = { key, file: new Uint8Array(await download(key)) };
  return new Response(kept.file, { headers: { 'Content-Type': typeOf(key), 'Cache-Control': 'no-cache' } });
}
