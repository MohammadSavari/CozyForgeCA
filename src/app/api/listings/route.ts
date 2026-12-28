import { revalidatePath } from 'next/cache';
import sharp from 'sharp';
import { db } from '@/core/db';
import { isPicture, kindOf, save } from '@/core/files';
import { ownerCall } from '@/features/access/session';
import { readListing, readPrice, saveListing } from '@/features/listings/listings';

const MOST = 10, MAX = 30_000_000;
const problem = (error: string) => Response.json({ error }, { status: 400 });

// Saves a listing of the shop page with its photos.
export async function POST(request: Request) {
  const refused = await ownerCall();
  if (refused) return refused;
  if (Number(request.headers.get('content-length')) > 100_000_000) return problem('The photos are too large to send together. Add a few at a time.');
  const form = await request.formData();
  const text = (name: string, max: number) => String(form.get(name) ?? '').replaceAll('\r\n', '\n').trim().slice(0, max);
  const id = text('id', 18), old = id ? await readListing(db(), id) : null;
  if (id && !old) return problem('This listing no longer exists.');
  const title = text('title', 140), priceCents = readPrice(text('price', 12)), product = text('product', 18);
  if (!title) return problem('Enter a title.');
  if (priceCents === null) return problem('Enter the price as a number, such as 34.99.');

  const nameOf = (key: string) => key.split('/').pop()!;
  const removed = form.getAll('remove').map(String), cover = text('cover', 100);
  const kept = (old?.photos ?? []).filter(key => !removed.includes(nameOf(key))).sort((a, b) => Number(nameOf(b) === cover) - Number(nameOf(a) === cover));
  const files = form.getAll('photos').filter((f): f is File => f instanceof File && f.size > 0);
  if (kept.length + files.length > MOST) return problem(`A listing can have ${MOST} photos.`);
  const photos: Buffer[] = [];
  for (const file of files) {
    const data = new Uint8Array(await file.arrayBuffer());
    if (file.size > MAX || !isPicture(kindOf(data))) return problem(`“${file.name}” is not a PNG, JPG or WebP picture of less than 30 MB.`);
    try {
      // Smaller, upright, and without the place and time that a phone writes into its photos.
      photos.push(await sharp(data).rotate().resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true }).webp({ quality: 85 }).toBuffer());
    } catch {
      return problem(`“${file.name}” could not be read. Save it again as JPG.`);
    }
  }

  const input = {
    productId: /^\d+$/.test(product) ? product : null, title, priceCents, description: text('description', 8000), ask: text('ask', 300),
    highlights: text('highlights', 2000).split('\n').map(t => t.trim()).filter(Boolean).slice(0, 12), active: form.get('active') === 'on', photos: kept,
  };
  // A new listing needs its number before its photos have a folder.
  const saved = await saveListing(db(), old?.id ?? null, input);
  if (!saved) return problem('This listing no longer exists.');
  if (photos.length) {
    const added = [];
    for (const photo of photos) added.push(await save(`listing-${saved}`, 'webp', photo));
    await saveListing(db(), saved, { ...input, photos: [...kept, ...added] });
  }
  revalidatePath('/shop', 'layout');
  return Response.json({ to: `/admin/listings?id=${saved}` });
}
