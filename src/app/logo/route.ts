
import { db } from '@/core/db';
import { download, typeOf } from '@/core/files';
import { logoKey } from '@/features/settings/store';

// Kept in memory, because everyone may ask for it and each download from Backblaze counts.
let kept: { key: string; file: Uint8Array<ArrayBuffer> } | null = null;

// The shop's logo, which everyone may see.
export async function GET() {
  const key = await logoKey(db());
  if (!key) return new Response(null, { status: 404 });
  if (kept?.key !== key) kept = { key, file: new Uint8Array(await download(key)) };
  return new Response(kept.file, { headers: { 'Content-Type': typeOf(key), 'Cache-Control': 'no-cache' } });
}
