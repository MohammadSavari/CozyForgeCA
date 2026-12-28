import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { gunzip } from 'node:zlib';
import { isOwner } from '@/features/access/session';
import { shop } from '@/features/settings/shop';
import { EXAMPLES } from '@/features/studios/examples';

const studios = path.join(/* turbopackIgnore: true */ process.cwd(), 'studios');
const TYPES: Record<string, string> = { '.js': 'text/javascript; charset=utf-8', '.json': 'application/json' };
// Only what the preview needs, never the design page itself.
const FILES = new Map([
  ...['engine.js', 'map.js', 'sky.json'].map(f => [f, path.join('map-sky', f)] as const),
  ...['_emoji', ...EXAMPLES.map(e => e.slug)].map(f => [`${f}.json`, path.join('live', `${f}.json.gz`)] as const),
]);

// What a visitor's browser needs to draw an example with other words. See src/features/studios/live.ts.
export async function GET(request: Request, { params }: RouteContext<'/examples/live/[file]'>) {
  const { file } = await params;
  const from = FILES.get(file), s = await shop();
  const none = () => new Response('Not found', { status: 404 });
  if (!from || !s.livePreview || (!s.showExamples && !(await isOwner()))) return none();
  const full = path.join(studios, from), info = await stat(full).catch(() => null);
  if (!info) return none();
  const tag = `"${info.size.toString(36)}-${Math.floor(info.mtimeMs).toString(36)}"`;
  const headers = { 'Content-Type': TYPES[path.extname(file)]!, 'Cache-Control': 'no-cache', ETag: tag };
  if (request.headers.get('if-none-match')?.includes(tag)) return new Response(null, { status: 304, headers });
  const data = await readFile(full);
  // Unpacked here: Next.js packs every answer itself.
  return new Response(new Uint8Array(from.endsWith('.gz') ? await promisify(gunzip)(data) : data), { headers });
}
