import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { isOwner } from '@/features/access/session';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.ttf': 'font/ttf', '.svg': 'image/svg+xml', '.png': 'image/png', '.txt': 'text/plain; charset=utf-8',
};
const root = path.join(/* turbopackIgnore: true */ process.cwd());

// The files of the design pages (studios/) and the fonts (fonts/). Only for the owner.
export async function GET(request: Request, { params }: RouteContext<'/studio/[...path]'>) {
  const none = () => new Response('Not found', { status: 404 });
  if (!(await isOwner())) return none();
  const parts = (await params).path;
  if (parts.some(p => !/^[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(p))) return none();

  if (parts.join('/') === 'fonts.css') {
    const list = JSON.parse(await readFile(path.join(root, 'fonts', 'fonts.json'), 'utf8')) as Record<string, Record<string, string>>;
    const css = Object.values(list).flatMap(g => Object.entries(g))
      .map(([name, file]) => `@font-face { font-family: "${name}"; src: url("/studio/fonts/${file}"); }`).join('\n');
    return new Response(css, { headers: { 'Content-Type': TYPES['.css']!, 'Cache-Control': 'no-cache' } });
  }

  const type = TYPES[path.extname(parts.at(-1)!)];
  const file = parts[0] === 'fonts' ? path.join(root, ...parts) : path.join(root, 'studios', ...parts);
  const info = type ? await stat(file).catch(() => null) : null;
  if (!info?.isFile()) return none();
  const tag = `"${info.size.toString(36)}-${Math.floor(info.mtimeMs).toString(36)}"`;
  const headers = { 'Content-Type': type!, 'Cache-Control': 'private, no-cache', ETag: tag };
  if (request.headers.get('if-none-match')?.includes(tag)) return new Response(null, { status: 304, headers });
  return new Response(new Uint8Array(await readFile(file)), { headers });
}
