import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { shop } from '@/features/settings/shop';
import { EXAMPLES } from '@/features/studios/examples';
import { FIRST } from '@/features/studios/light';
import { litPicture } from '@/features/studios/lit-picture';

const folder = path.join(/* turbopackIgnore: true */ process.cwd(), 'studios', 'examples');

// The pictures of the example lamps, in the shop's light. Open to everyone, like the page.
export async function GET(request: Request, { params }: RouteContext<'/examples/[picture]'>) {
  const { picture } = await params;
  if (!EXAMPLES.some(e => picture === `${e.slug}.webp` || picture === `${e.slug}-small.webp`)) return new Response('Not found', { status: 404 });
  const s = await shop();
  const to = { glow: s.glow, back: s.stage };
  const tag = `"${picture}-${to.glow}-${to.back}"`;
  const headers = { 'Content-Type': 'image/webp', 'Cache-Control': 'no-cache', ETag: tag };
  if (request.headers.get('if-none-match')?.includes(tag)) return new Response(null, { status: 304, headers });
  const read = () => readFile(path.join(folder, picture));
  return new Response(new Uint8Array(await litPicture(`examples/${picture}`, read, FIRST, to) ?? await read()), { headers });
}
