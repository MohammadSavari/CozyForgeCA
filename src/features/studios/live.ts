// Draws an example again with the words, the font and the answers of a visitor, in the browser. No Next.js here, so it can be tested.
// studios/make-live.mts prepares the files. Maps and skies are drawn by the engine of the design page itself; in a cloud, the name takes the
// place of the old one. It is a preview: the workshop always makes the real design.

/* eslint-disable @typescript-eslint/no-explicit-any -- the engine is plain JavaScript */
export type Scene = Record<string, any>;
interface Cloud { w: number; h: number; cut: string; sky: string[]; name: { x: number; y: number; w: number; h: number } }
// "looks" says which scene or cloud belongs to the answers. "follow": the second line has the font of the first.
export interface LiveFile { looks: Record<string, number>; scenes?: Scene[]; maps?: { step: number; data: unknown }[]; follow?: boolean; clouds?: Cloud[] }
export interface Engine { renderPanel(scene: Scene, sky: unknown): { svg: string } }
export interface Tools {
  engine: Engine | null; sky: unknown; emoji: Record<string, unknown>;
  width(text: string, font: string): number; // of one line, in font sizes
  ink(text: string, font: string): { left: number; right: number; up: number; down: number }; // how far the letters reach from their starting point, in font sizes
}

export const lookKey = (labels: (string | null)[]) => labels.map(l => l ?? '').join('|');
const escaped = (t: string) => t.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

// A line is [x, y, x, y, ...]. Files keep it in whole steps, to be small.
export const isLine = (v: unknown): v is number[] => Array.isArray(v) && v.length > 3 && v.every(n => typeof n === 'number');
function metres(data: unknown, step: number): unknown {
  if (isLine(data)) return data.map(n => n * step);
  if (Array.isArray(data)) return data.map(v => metres(v, step));
  return data && typeof data === 'object' ? Object.fromEntries(Object.entries(data).map(([k, v]) => [k, metres(v, step)])) : data;
}
// Once for each file, not for each letter that is typed.
export const unpack = (file: LiveFile): LiveFile => (file.maps ? { ...file, maps: file.maps.map(m => ({ step: 1, data: metres(m.data, m.step) })) } : file);

const EDGE = 'stroke="currentColor" stroke-opacity="0.18"';

// The file must be unpacked.
export function drawLive(file: LiveFile, look: string, words: string, second: string, font: string, tools: Tools): string {
  const at = file.looks[look];
  if (at === undefined) throw new Error(`There is no drawing for "${look}".`);
  return file.clouds ? cloud(file.clouds[at]!, words, font, tools) : chart(file, file.scenes![at]!, words, second, font, tools);
}

// The same rule as on the design page: Persian and Arabic letters are only in Amiri.
export const secondFont = (file: LiveFile, scene: Scene, second: string, font: string): string => (/[\u0600-\u06ff\u0750-\u077f]/.test(second) ? 'Amiri' : file.follow ? font : scene.panel.font2);

function chart(file: LiveFile, scene: Scene, words: string, second: string, font: string, { engine, sky, emoji, width }: Tools): string {
  const maps = scene.street?.maps.map((m: any) => ({ ...m, data: file.maps![m.data]!.data }));
  const { svg } = engine!.renderPanel({
    ...scene, emoji, ...(maps && { street: { ...scene.street, maps, data: maps.map((m: any) => m.data) } }),
    panel: { ...scene.panel, title: words, line2: second, font, font2: secondFont(file, scene, second, font), measure: width },
  }, sky);
  // The edge of the acrylic is faint, as in the pictures. A rectangle has none of its own there, and a disc also has the line of the laser.
  return svg.replace(/<g id="CUT">.*?<\/g>/, '').replace('stroke-opacity="0.35" stroke-width="0.4"', 'stroke-opacity="0.18" stroke-width="0.7"').replace(/(<rect width="[^"]*" height="[^"]*" fill="#14110d")\/>/, `$1 ${EDGE} stroke-width="0.8"/>`).replace(/(width|height)="([\d.]+)mm"/g, (_, side, mm) => `${side}="${Number(mm) * 6}"`);
}

function cloud({ w, h, cut, sky, name }: Cloud, words: string, font: string, { ink }: Tools): string {
  const { left, right, up, down } = ink(words, font);
  const size = Math.min(name.w / (left + right), name.h / (up + down));
  const half = [(left + right) * size / 2, (up + down) * size / 2] as const;
  // A longer name may reach stars that were beside the old one. The real design gets new places for them.
  const free = (d: string) => {
    const points = [...d.matchAll(/[MLQ]\s*(-?[\d.]+) (-?[\d.]+)/g)].map(m => [Number(m[1]), Number(m[2])] as const);
    return !points.some(([x, y]) => Math.abs(x - name.x) < half[0] + 1 && Math.abs(y - name.y) < half[1] + 1);
  };
  const moon = (d: string) => d.length > 2000;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w * 6}" height="${h * 6}"><path d="${cut}" fill="none" ${EDGE} stroke-width="0.7"/>`
    + sky.filter(d => moon(d) || free(d)).map(d => `<path d="${d}" fill="currentColor"/>`).join('')
    + `<text x="${(name.x - half[0] + left * size).toFixed(2)}" y="${(name.y + half[1] - down * size).toFixed(2)}" font-size="${size.toFixed(3)}" font-family="${escaped(font)}" fill="currentColor">${escaped(words)}</text></svg>`;
}
