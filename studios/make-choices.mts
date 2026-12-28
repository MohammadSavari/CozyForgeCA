// Draws the pictures of choices.json: every option of a setting, side by side, as the design pages draw it.
//
//   npm run choices               all of them
//   npm run choices -- fonts      only the ones named
//
// Needs Chrome (or CHROME=<path>), Python as for the site, and the internet for streets that were not fetched before.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { FIRST } from '../src/features/studios/light.ts';
import { STUDIOS } from './index.ts';

type Values = Record<string, unknown>;
interface Chart { slug: string; studio: string; title: string; text: string; columns: number; width: number; height: number; example?: string; base?: Values; cells: { label: string; values: Values }[] }
interface Example { slug: string; studio: string; state: { values?: Values; pinEmo?: string[] } & Values }

const root = path.join(import.meta.dirname, '..');
const json = async (file: string) => JSON.parse(await readFile(path.join(root, file), 'utf8'));
const charts = await json('studios/choices.json') as Chart[], examples = await json('studios/examples.json') as Example[];
const fonts = Object.values(await json('fonts/fonts.json') as Record<string, Record<string, string>>).flatMap(g => Object.entries(g));
const asked = process.argv.slice(2);
for (const slug of asked) if (!charts.some(c => c.slug === slug)) throw new Error(`choices.json has no "${slug}"`);

/* ---------- the parts of the site that the design pages use, only for this computer ---------- */
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.ttf': 'font/ttf' };
const python = (job: string, input: string) => new Promise<string>((resolve, reject) => {
  const child = spawn(process.env.PYTHON?.trim() || (process.platform === 'win32' ? 'python' : 'python3'), ['-B', path.join(root, 'python', 'run.py'), job], { env: { ...process.env, PYTHONUTF8: '1' }, windowsHide: true });
  let out = '', errors = '';
  child.stdout.setEncoding('utf8').on('data', d => { out += d; });
  child.stderr.on('data', d => { errors += d; });
  child.on('error', reject).on('close', code => (code ? reject(new Error(errors.trim().split('\n').at(-1))) : resolve(out)));
  child.stdin.end(input);
});
const server = createServer(async (request, response) => {
  const send = (status: number, type: string, body: string | Buffer) => response.writeHead(status, { 'Content-Type': type }).end(body);
  try {
    const url = decodeURIComponent(new URL(request.url!, 'http://x').pathname);
    const job = /^\/api\/studio\/(streets|lamp)$/.exec(url)?.[1];
    if (job) {
      let body = '';
      for await (const part of request) body += part;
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

const WIDTH = 1200;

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
type Tab = Awaited<ReturnType<typeof newTab>>;
async function newTab() {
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

/* ---------- the pictures ---------- */
async function drawings(tab: Tab, chart: Chart): Promise<string[]> {
  const example = examples.find(e => e.slug === chart.example);
  if (!example) throw new Error(`${chart.slug}: there is no example "${chart.example}"`);
  const page = STUDIOS.find(s => s.slug === example.studio)!.page;
  await tab.go('/studio/' + page);
  const made: string[] = [];
  for (const cell of chart.cells) {
    const values = { ...chart.base, ...cell.values };
    const state = example.state.values ? { ...example.state, values: { ...example.state.values, ...values } } : { ...example.state, ...values };
    if (values.mpin === 'emoji') state.pinEmo = ['🌸', '🌸'];
    made.push(await tab.run(async s => {
      const studio = (window as any).Studio;
      await studio.ready;
      studio.setState(s);
      await studio.exportDesign();
      return document.querySelector('#chart svg, #picture svg')!.outerHTML;
    }, state));
  }
  return made;
}

async function picture(tab: Tab, chart: Chart) {
  const words = !chart.example;
  const cells = words ? chart.cells.map(c => String(c.values.font)) : await drawings(tab, chart);
  await tab.go('/sheet');
  const height = await tab.run(async ({ chart, cells, words, light }) => {
    const style = document.createElement('style');
    style.textContent = `
      * { box-sizing: border-box; margin: 0; }
      body { display: grid; grid-template-columns: repeat(${chart.columns * 2}, 1fr); gap: 0 28px; padding: 32px 28px 0; background: ${light.back}; color: color-mix(in srgb, ${light.glow} 55%, white); }
      figure { display: grid; grid-column: span 2; grid-row: span 2; grid-template-rows: subgrid; align-items: end; min-width: 0; }
      figcaption { align-self: start; margin: 14px 0 36px; font: 34px/1.2 Lato; text-align: center; text-wrap: balance; }
      .art { position: relative; }
      .art svg { display: block; width: 100%; height: auto; }
      .art > :nth-child(-n+2) { position: absolute; inset: 0; color: ${light.glow}; }
      .art > :nth-child(1) { filter: blur(9px); opacity: 0.3; }
      .art > :nth-child(2) { filter: blur(2.5px); opacity: 0.35; }
      .art > :nth-child(3) { position: relative; }
      .word { font-size: 78px; line-height: 1.3; text-align: center; white-space: nowrap; }
      .words figcaption { margin: 0 0 40px; font-size: 28px; color: ${light.glow}; opacity: 0.8; }`;
    document.head.append(style);
    document.body.classList.toggle('words', words);
    for (const [i, cell] of cells.entries()) {
      const figure = document.createElement('figure'), art = document.createElement('div'), name = document.createElement('figcaption');
      art.className = 'art';
      for (let layer = 0; layer < 3; layer++) {
        const one = document.createElement('div');
        if (words) { one.className = 'word'; one.style.fontFamily = `"${cell}"`; one.textContent = 'Nora & James'; }
        else {
          one.innerHTML = cell;
          const svg = one.querySelector('svg')!;
          for (const e of svg.querySelectorAll('.handle')) e.remove();
          for (const e of svg.querySelectorAll('[stroke="#8a93a8"], [stroke="#ff0000"]')) { e.setAttribute('stroke', 'currentColor'); e.setAttribute('stroke-opacity', '0.35'); }
          // The dark sheet hides the glow under it. The sheet of a rectangular lamp gets an edge instead.
          const sheet = svg.querySelector(':scope > [fill="#14110d"]');
          sheet?.setAttribute('fill', 'none');
          if (sheet?.localName === 'rect' && sheet.getAttribute('height') !== sheet.getAttribute('width')) for (const [k, v] of Object.entries({ stroke: 'currentColor', 'stroke-opacity': '0.35', 'stroke-width': '0.8' })) sheet.setAttribute(k, v);
        }
        art.append(one);
      }
      name.textContent = chart.cells[i]!.label;
      const left = cells.length % chart.columns; // a last row that is not full is in the middle
      if (left && i === cells.length - left) figure.style.gridColumn = `${chart.columns - left + 1} / span 2`;
      figure.append(art, name);
      document.body.append(figure);
    }
    await Promise.all([...document.fonts].map(f => f.load()));
    await document.fonts.ready;
    if (words) for (const e of document.querySelectorAll<HTMLElement>('.word')) if (e.scrollWidth > e.clientWidth) throw new Error(`${e.style.fontFamily} is too wide`);
    return Math.ceil(document.body.getBoundingClientRect().height);
  }, { chart, cells, words, light: FIRST });
  const { data } = await tab.call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: WIDTH, height, scale: 1 } });
  await sharp(Buffer.from(data, 'base64')).webp({ quality: 88, effort: 6 }).toFile(path.join(root, 'studios', 'choices', `${chart.slug}.webp`));
  Object.assign(chart, { width: WIDTH, height });
}

let failed = 0;
try {
  const todo = charts.filter(c => !asked.length || asked.includes(c.slug));
  // A few at a time: more would ask OpenStreetMap for too much at once.
  await Promise.all(Array.from({ length: Math.min(4, todo.length) }, async () => {
    const tab = await newTab();
    for (let chart; (chart = todo.shift());) {
      try {
        await picture(tab, chart);
        console.log(`${chart.slug}: ${chart.width} x ${chart.height}`);
      } catch (error) {
        failed++;
        console.error(`${chart.slug}: ${error instanceof Error ? error.message : error}`);
      }
    }
  }));
  await writeFile(path.join(root, 'studios', 'choices.json'), `[\n${charts.map(c => '  ' + JSON.stringify(c)).join(',\n')}\n]\n`);
} finally {
  const gone = new Promise(done => browser.on('close', done));
  browser.kill();
  await gone;
  server.close();
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }).catch(() => {});
}
process.exit(failed ? 1 : 0);
