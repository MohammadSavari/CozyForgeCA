// Opens the design pages in Chrome, without the site, and lets them draw. For make-choices.mts and make-examples.mts, on this computer only.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { STUDIOS } from './index.ts';

export const root = path.join(import.meta.dirname, '..');
export const json = async (file: string) => JSON.parse(await readFile(path.join(root, file), 'utf8'));
const fonts = Object.values(await json('fonts/fonts.json') as Record<string, Record<string, string>>).flatMap(g => Object.entries(g));

/* ---------- the parts of the site that the design pages use, only for this computer ---------- */
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.ttf': 'font/ttf' };
export const python = (job: string, input: string) => new Promise<string>((resolve, reject) => {
  const child = spawn(process.env.PYTHON?.trim() || (process.platform === 'win32' ? 'python' : 'python3'), ['-B', path.join(root, 'python', 'run.py'), job], { env: { ...process.env, PYTHONUTF8: '1' }, windowsHide: true });
  let out = '', errors = '';
  child.stdout.setEncoding('utf8').on('data', d => { out += d; });
  child.stderr.on('data', d => { errors += d; });
  child.on('error', reject).on('close', code => (code ? reject(new Error(errors.trim().split('\n').at(-1))) : resolve(out)));
  child.stdin.end(input);
});
// With "wide", streets are fetched for the largest shape, so that one answer serves every shape of map.
export const streets = { wide: false };
const server = createServer(async (request, response) => {
  const send = (status: number, type: string, body: string | Buffer) => response.writeHead(status, { 'Content-Type': type }).end(body);
  try {
    const url = decodeURIComponent(new URL(request.url!, 'http://x').pathname);
    const job = /^\/api\/studio\/(streets|lamp)$/.exec(url)?.[1];
    if (job) {
      let body = '';
      for await (const part of request) body += part;
      if (job === 'streets' && streets.wide) { const asked = JSON.parse(body); if (asked.radius <= 12000) body = JSON.stringify({ ...asked, reach: 1.45 }); }
      const answer = await python(job, body), { problem } = JSON.parse(answer);
      return send(problem ? 422 : 200, TYPES['.json']!, problem ? JSON.stringify({ error: problem }) : answer);
    }
    if (url === '/sheet') return send(200, TYPES['.html']!, '<!DOCTYPE html><html lang="en"><link rel="stylesheet" href="/studio/fonts.css"><body></body></html>');
    if (url === '/studio/fonts.css') return send(200, TYPES['.css']!, fonts.map(([name, file]) => `@font-face { font-family: "${name}"; src: url("/studio/fonts/${file}"); }`).join('\n'));
    const file = path.join(root, url.startsWith('/studio/fonts/') ? '' : 'studios', url.replace(/^\/studio\//, '')), type = TYPES[path.extname(file)];
    if (!type || !file.startsWith(root)) return send(404, 'text/plain', '');
    send(200, type, await readFile(file));
  } catch (error) {
    send(500, TYPES['.json']!, JSON.stringify({ error: String(error) }));
  }
});
await new Promise<void>(done => server.listen(0, '127.0.0.1', done));
const site = `http://127.0.0.1:${(server.address() as { port: number }).port}`;

export const WIDTH = 1200;

/* ---------- Chrome, through its debugging port ---------- */
const chrome = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => p && existsSync(p));
if (!chrome) throw new Error('Chrome was not found. Set CHROME to its path.');
const profile = await mkdtemp(path.join(tmpdir(), 'choices-'));
const browser = spawn(chrome, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--hide-scrollbars', '--force-color-profile=srgb', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const address = await new Promise<string>((resolve, reject) => {
  let said = '';
  browser.stderr!.on('data', d => { said += d; const m = /DevTools listening on ws:\/\/([^/]+)/.exec(said); if (m) resolve(m[1]!); });
  browser.on('close', () => reject(new Error('Chrome did not start: ' + said.slice(-300))));
});
export type Tab = Awaited<ReturnType<typeof newTab>>;
export async function newTab() {
  const target = await (await fetch(`http://${address}/json/new?about:blank`, { method: 'PUT' })).json() as { webSocketDebuggerUrl: string };
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise(done => socket.addEventListener('open', done));
  let count = 0, loaded = () => {};
  const open = new Map<number, (answer: { result?: any; error?: { message: string } }) => void>();
  socket.addEventListener('message', event => {
    const m = JSON.parse(String(event.data));
    if (m.id) { open.get(m.id)?.(m); open.delete(m.id); }
    if (m.method === 'Page.loadEventFired') loaded();
  });
  const call = (method: string, params: object = {}) => new Promise<any>((resolve, reject) => {
    open.set(++count, m => (m.error ? reject(new Error(m.error.message)) : resolve(m.result)));
    socket.send(JSON.stringify({ id: count, method, params }));
  });
  await call('Page.enable');
  await call('Network.enable');
  await call('Network.setBlockedURLs', { urls: ['*tile.openstreetmap.org*'] }); // the small map for choosing a place is not needed
  await call('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: 1000, deviceScaleFactor: 1, mobile: false });
  return {
    call,
    async go(url: string) {
      const done = new Promise<void>(resolve => { loaded = resolve; });
      await call('Page.navigate', { url: site + url });
      await done;
    },
    // Runs a function in the page, with plain data in and out.
    async run<A, R>(what: (input: A) => R | Promise<R>, input: A): Promise<R> {
      const r = await call('Runtime.evaluate', { expression: `(${what})(${JSON.stringify(input)})`, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
      return r.result.value;
    },
  };
}

// Opens saved designs in their design page, one after the other. Gives the picture on the page and the design for the laser.
export async function drawn(tab: Tab, studio: string, states: unknown[]) {
  await tab.go('/studio/' + STUDIOS.find(s => s.slug === studio)!.page);
  const made: { shown: string; svg: string; warning: string }[] = [];
  for (const state of states) {
    made.push(await tab.run(async s => {
      const page = (window as any).Studio;
      await page.ready;
      page.setState(s);
      const { svg, warning } = await page.exportDesign();
      return { shown: document.querySelector('#chart svg, #picture svg')!.outerHTML, svg, warning: warning ?? '' };
    }, state));
  }
  return made;
}

// A few at a time: more would ask OpenStreetMap for too much at once. Returns how many failed.
export async function each<T extends { slug: string }>(list: T[], work: (tab: Tab, one: T) => Promise<string>, together = 4): Promise<number> {
  const todo = [...list];
  let failed = 0;
  await Promise.all(Array.from({ length: Math.min(together, todo.length) }, async () => {
    const tab = await newTab();
    for (let one; (one = todo.shift());) {
      try {
        console.log(`${one.slug}: ${await work(tab, one)}`);
      } catch (error) {
        failed++;
        console.error(`${one.slug}: ${error instanceof Error ? error.message : error}`);
      }
    }
  }));
  return failed;
}

export async function close() {
  const gone = new Promise(done => browser.on('close', done));
  browser.kill();
  await gone;
  server.close();
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }).catch(() => {});
}
