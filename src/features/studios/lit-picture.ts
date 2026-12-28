import 'server-only';
import sharp from 'sharp';
import { relight, type Light } from './light';

// Pictures in today's light. The last ones are kept in memory, because each takes a moment to make.

const KEPT = 120;
const ready = new Map<string, Promise<Uint8Array | null>>();
let queue: Promise<unknown> = Promise.resolve(); // one at a time: a large picture needs a lot of memory

const same = (a: Light, b: Light) => a.glow.toLowerCase() === b.glow.toLowerCase() && a.back.toLowerCase() === b.back.toLowerCase();

// Null when the picture is right as it is. "name" must stand for one file that never changes.
export async function litPicture(name: string, read: () => Promise<Uint8Array>, from: Light, to: Light): Promise<Uint8Array | null> {
  if (same(from, to)) return null;
  const key = [name, from.glow, from.back, to.glow, to.back].join(' ');
  let made = ready.get(key);
  if (!made) {
    made = queue.then(async () => {
      const { data, info } = await sharp(await read()).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      if (!relight(data, from, to)) return null;
      return sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).webp({ quality: 90, effort: 2 }).toBuffer();
    });
    queue = made.catch(() => {});
    made.catch(() => ready.delete(key));
  } else {
    ready.delete(key); // to the end: the one unused for longest goes first
  }
  ready.set(key, made);
  if (ready.size > KEPT) ready.delete(ready.keys().next().value!);
  return made;
}
