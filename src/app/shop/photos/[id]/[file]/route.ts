import { db } from '@/core/db';
import { download } from '@/core/files';
import { isOwner } from '@/features/access/session';
import { readListing } from '@/features/listings/listings';
import { isOpen } from '@/features/settings/shop';

// The last photos stay in memory, because everyone may ask for them and each download from Backblaze counts.
const kept = new Map<string, Uint8Array<ArrayBuffer>>();

// The photos of listings that visitors can see. The owner sees all.
export async function GET(_: Request, { params }: RouteContext<'/shop/photos/[id]/[file]'>) {
  const { id, file } = await params;
  const listing = await readListing(db(), id);
  const key = listing?.photos.find(k => k.endsWith(`/${file}`));
  if (!listing || !key || !(listing.active && await isOpen('shop') || await isOwner())) return new Response('Not found', { status: 404 });
  const photo = kept.get(key) ?? new Uint8Array(await download(key));
  kept.delete(key);
  kept.set(key, photo);
  if (kept.size > 60) kept.delete(kept.keys().next().value!);
  return new Response(photo, { headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'private, max-age=3600' } });
}
