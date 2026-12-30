import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

// The drawing code of the map and sky pages is a plain browser script.
interface Info { moves: Record<string, { by: number; up: number; down: number }>; boxes: Record<string, [number, number, number]>; touching: string[][]; ring: number }
interface Engine { renderPanel(s: unknown, sky: unknown): { svg: string; info: Info }; jdFromMs(ms: number): number }
const page = vm.createContext({});
page.window = page;
vm.runInContext(readFileSync(new URL('../studios/map-sky/engine.js', import.meta.url), 'utf8'), page);
const engine = (page as unknown as { Sky: Engine }).Sky;
const sky: unknown = JSON.parse(readFileSync(new URL('../studios/map-sky/sky.json', import.meta.url), 'utf8'));

const draw = (move: object | undefined, more: object = {}, disc: object | null = null) => engine.renderPanel({
  theme: 'laser', lat: 45.4, lon: -75.7, jd: engine.jdFromMs(Date.UTC(2026, 5, 1, 3)), mode: 'local', proj: 'stereo', limit: 120, layers: { stars: true, lines: true, caption: true }, maglim: 5, starNameMag: 1,
  caption: 'Ottawa', diameter: 140, forExport: true,
  panel: { w: 150, h: 200, map: 138, margin: 6, cut: true, finished: false, title: 'Hello', line2: 'You and me', font: 'A', size: 1, size2: 1, move, disc, ...more },
}, sky);
const round = { d: 140, tab: true, tabW: 70, tabH: 16, pos: { title: 'top', line2: 'below', caption: 'off' } };

test('without moving, the drawing is what it always was', () => {
  for (const disc of [null, round]) assert.equal(draw({ map: 0, title: 0, line2: 0 }, {}, disc).svg, draw(undefined, {}, disc).svg);
  assert.deepEqual(draw(undefined).info.touching.length, 0);
});

test('a long message leaves 10 mm free at both sides of a sheet, where a wooden stand covers it', () => {
  for (const [title, line2] of [['A message that is much too long for one line', 'You and me'], ['Hello', 'A second line that is much too long for one line of this sheet']]) {
    const { boxes } = draw(undefined, { title, line2, size: 3, size2: 3 }).info;
    for (const key of ['title', 'line2']) assert.ok(150 / 2 - boxes[key]![2] >= 10, `${title}: ${key}`);
  }
});

test('each part moves by itself, and stops at the edge', () => {
  const before = draw(undefined).info, after = draw({ title: -5 }).info;
  assert.ok(Math.abs(after.boxes.title![0] - before.boxes.title![0] - 5) < 0.01);
  assert.deepEqual([...after.boxes.line2!], [...before.boxes.line2!]);
  assert.deepEqual([...after.boxes.map!], [...before.boxes.map!]);

  const far = draw({ line2: -500, map: 500 }).info;
  assert.ok(Math.abs(far.boxes.line2![1] - 197) < 0.01);
  assert.ok(Math.abs(far.boxes.map![0] - 3) < 0.01);
  assert.ok(far.moves.line2!.down < 0.01);
});

test('says when a text lies on the map or on another text', () => {
  const pairs = (move: object) => draw(move).info.touching.map(p => p.join('+'));
  assert.ok(pairs({ title: 40 }).includes('title+map'));
  assert.ok(pairs({ title: -14 }).includes('title+line2'));
});

test('on a disc the map gets smaller to make room, and curved texts stay', () => {
  const before = draw(undefined, {}, round).info, after = draw({ map: 10, line2: 2 }, {}, round).info;
  assert.ok(after.ring < before.ring);
  assert.equal(after.moves.title, undefined);
  assert.ok(Math.abs(after.moves.line2!.by - 2) < 0.01);
  assert.ok(after.boxes.map![0] >= 0 && after.boxes.map![1] <= 140);
});
