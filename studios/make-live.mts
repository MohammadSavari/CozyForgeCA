// Prepares what a visitor's browser needs to draw an example again with other words: live/<slug>.json.gz. See src/features/studios/live.ts.
//
//   npm run live               only the examples without a file
//   npm run live -- paris      the ones named
//
// Needs Chrome (or CHROME=<path>), Python as for the site, and the internet for streets that were not fetched before.
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { isLine, lookKey, type LiveFile, type Scene } from '../src/features/studios/live.ts';
import { close, drawn, each, json, root, streets, type Tab } from './draw.mts';

type Values = Record<string, unknown>;
interface Example { slug: string; studio: string; state: { values?: Values } & Values }
interface Choice { studio: string; main?: boolean; for?: string[]; cells: { label: string; values: Values }[] }

const examples = await json('studios/examples.json') as Example[], choices = (await json('studios/choices.json') as Choice[]).filter(c => c.main);
const folder = path.join(root, 'studios', 'live'), file = (slug: string) => path.join(folder, `${slug}.json.gz`);
const asked = process.argv.slice(2);
for (const slug of asked) if (!examples.some(e => e.slug === slug)) throw new Error(`examples.json has no "${slug}"`);

// Every combination of answers a visitor can give, "as on this lamp" included.
function looks(studio: string) {
  let all: { labels: (string | null)[]; values: Values }[] = [{ labels: [], values: {} }];
  for (const c of choices.filter(x => (x.for ?? [x.studio]).includes(studio))) {
    all = all.flatMap(a => [{ label: null, values: {} }, ...c.cells].map(cell => ({ labels: [...a.labels, cell.label], values: { ...a.values, ...cell.values } })));
  }
  return all;
}

// Coordinates as whole steps: enough for a picture, and a fraction of the size. Lines and areas shorter than a step are left out.
const GONE = Symbol('too small');
function smaller(data: unknown, step: number): unknown {
  if (isLine(data)) {
    const line: number[] = [];
    for (let i = 0; i + 1 < data.length; i += 2) {
      const x = Math.round(data[i]! / step), y = Math.round(data[i + 1]! / step);
      if (x !== line.at(-2) || y !== line.at(-1)) line.push(x, y);
    }
    return line.length > 2 ? line : GONE;
  }
  if (Array.isArray(data)) {
    const parts = data.map(v => smaller(v, step));
    // A road is [kind, line], an area [outline, ...holes]: nothing is left without the line or the outline.
    if (typeof data[0] === 'number' || isLine(data[0])) return parts.includes(GONE) && (typeof data[0] === 'number' || parts[0] === GONE) ? GONE : parts.filter(v => v !== GONE);
    return parts.filter(v => v !== GONE);
  }
  return data && typeof data === 'object' ? Object.fromEntries(Object.entries(data).map(([k, v]) => [k, smaller(v, step)])) : data;
}

async function chart(tab: Tab, example: Example): Promise<LiveFile> {
  const looksOf: Record<string, number> = {}, scenes: Scene[] = [], maps: NonNullable<LiveFile['maps']> = [], known = new Map<string, number>();
  for (const [i, look] of looks(example.studio).entries()) {
    const state = { ...example.state, values: { ...example.state.values, ...look.values } };
    if (!i) await drawn(tab, example.studio, [state]);
    const scene = await tab.run(async ({ state, seen }) => {
      const page = (window as any).Studio;
      page.setState(state);
      await page.exportDesign();
      const s = { ...page.scene(), emoji: {} };
      const data: Record<string, unknown> = {};
      if (s.street) {
        s.street = { ...s.street, data: null, maps: s.street.maps.map((m: any) => {
          const key = [m.lat, m.lon, m.radius, m.projection].join();
          if (!seen.includes(key)) data[key] = m.data;
          return { ...m, data: key };
        }) };
      }
      return { s, data };
    }, { state, seen: [...known.keys()] });
    for (const [key, data] of Object.entries(scene.data)) {
      known.set(key, maps.length);
      // Steps of about 0.04 mm on the lamp, and 0.1 mm for the coasts of a globe.
      const radius = Number(key.split(',')[2]), step = radius / (radius > 15000 ? 600 : 1500);
      maps.push({ step, data: smaller(data, step) });
    }
    for (const m of scene.s.street?.maps ?? []) m.data = known.get(m.data);
    const same = scenes.findIndex(x => JSON.stringify(x) === JSON.stringify(scene.s));
    looksOf[lookKey(look.labels)] = same < 0 ? scenes.push(scene.s) - 1 : same;
  }
  return { looks: looksOf, scenes, maps, follow: !example.state.values!.pfont2 };
}

async function cloud(tab: Tab, example: Example): Promise<LiveFile> {
  const looksOf: Record<string, number> = {}, clouds: NonNullable<LiveFile['clouds']> = [];
  const v = example.state, width = Number(v.width), s = width / 150;
  for (const look of looks(example.studio)) {
    const [design] = await drawn(tab, example.studio, [{ ...v, ...look.values }]);
    const svg = design!.svg, [, w, h] = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg)!;
    const paths = [...svg.matchAll(/<path ([^>]*?)\/?>/g)].map(m => m[1]!), d = (p: string) => / d="([^"]*)"/.exec(p)![1]!;
    const cut = paths.find(p => p.includes('stroke="#ff0000"'))!, [, ...sky] = paths.filter(p => p !== cut); // the first is the name
    looksOf[lookKey(look.labels)] = clouds.push({ w: Number(w), h: Number(h), cut: d(cut), sky: sky.map(d),
      name: { x: 5 + 86 * s, y: 5 + 62 * s - Number(v.nameUp ?? 0), w: Number(v.nameWidth) / 100 * width, h: Number(v.nameHeight) / 100 * 90 * s } }) - 1;
  }
  return { looks: looksOf, clouds };
}

let failed = 0;
try {
  streets.wide = true;
  await mkdir(folder, { recursive: true });
  // The emoji that visitors use most. All of them would be 6 MB.
  const emoji = JSON.parse(await readFile(path.join(root, 'studios/map-sky/emoji.json'), 'utf8')) as Record<string, unknown>;
  await writeFile(file('_emoji'), gzipSync(JSON.stringify(Object.fromEntries([...'❤♡💕💖★☆✨🌟🌙☀🐾🏠🍁❄🌲🎓♾'].filter(e => emoji[e]).map(e => [e, emoji[e]]))), { level: 9 }));
  failed = await each(examples.filter(e => (asked.length ? asked.includes(e.slug) : !existsSync(file(e.slug)))), async (tab, example) => {
    const packed = gzipSync(JSON.stringify(await (example.state.values ? chart : cloud)(tab, example)), { level: 9 });
    await writeFile(file(example.slug), packed);
    return `${Math.round(packed.length / 1024)} kB`;
  }, 1); // the widest streets of every map: one at a time, or the OpenStreetMap servers refuse
} finally {
  await close();
}
process.exit(failed ? 1 : 0);
