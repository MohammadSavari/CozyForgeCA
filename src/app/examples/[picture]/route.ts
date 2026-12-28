import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { shop } from '@/features/settings/shop';
import { CHOICES, EXAMPLES } from '@/features/studios/examples';
import { FIRST } from '@/features/studios/light';
import { litPicture } from '@/features/studios/lit-picture';

const folder = path.join(/* turbopackIgnore: true */ process.cwd(), 'studios');
const FILES = new Map([
  ...EXAMPLES.flatMap(e => [`${e.slug}.webp`, `${e.slug}-small.webp`]).map(f => [f, path.join('examples', f)] as const),
  ...CHOICES.map(c => [`choice-${c.slug}.webp`, path.join('choices', `${c.slug}.webp`)] as const),
]);

// The pictures of the example lamps and of the choices, in the shop's light. Open to everyone, like the page.
export async function GET(request: Request, { params }: RouteContext<'/examples/[picture]'>) {
  const { picture } = await params;
  const file = FILES.get(picture);
  if (!file) return new Response('Not found', { status: 404 });
  const s = await shop();
  const to = { glow: s.glow, back: s.stage };
  const drawn = Math.round((await stat(path.join(folder, file))).mtimeMs); // a picture may be drawn again under the same name
  const tag = `"${picture}-${drawn}-${to.glow}-${to.back}"`;
  const headers = { 'Content-Type': 'image/webp', 'Cache-Control': 'no-cache', ETag: tag };
  if (request.headers.get('if-none-match')?.includes(tag)) return new Response(null, { status: 304, headers });
  const read = () => readFile(path.join(folder, file));
  return new Response(new Uint8Array(await litPicture(`examples/${picture}-${drawn}`, read, FIRST, to) ?? await read()), { headers });
}
