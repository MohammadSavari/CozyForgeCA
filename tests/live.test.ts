import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import { gunzipSync } from 'node:zlib';
import choices from '../studios/choices.json' with { type: 'json' };
import examples from '../studios/examples.json' with { type: 'json' };
import { drawLive, lookKey, unpack, type Engine, type LiveFile, type Tools } from '../src/features/studios/live.ts';

const read = (file: string) => readFileSync(new URL(`../studios/${file}`, import.meta.url));
const file = (slug: string) => JSON.parse(gunzipSync(read(`live/${slug}.json.gz`)).toString('utf8')) as LiveFile;
const page = vm.createContext({});
page.window = page;
for (const f of ['engine.js', 'map.js']) vm.runInContext(read(`map-sky/${f}`).toString('utf8'), page);
const tools: Tools = {
  engine: (page as unknown as { Sky: Engine }).Sky, sky: JSON.parse(read('map-sky/sky.json').toString('utf8')), emoji: {},
  width: t => t.length * 0.5, ink: t => ({ left: 0, right: t.length * 0.5, up: 0.7, down: 0.2 }),
};

test('every example can be drawn again, for every answer a visitor can give: npm run live', () => {
  for (const e of examples) {
    const { looks, scenes, clouds } = file(e.slug);
    const asked = choices.filter(c => 'main' in c && c.main && ('for' in c && c.for ? c.for : [c.studio]).includes(e.studio));
    const keys = asked.reduce<(string | null)[][]>((all, c) => all.flatMap(a => [null, ...c.cells.map(x => x.label)].map(l => [...a, l])), [[]]).map(lookKey);
    assert.deepEqual(Object.keys(looks).sort(), keys.sort(), e.slug);
    for (const at of Object.values(looks)) assert.ok((clouds ?? scenes)![at], e.slug);
    // Made from the example as it is now.
    const state = e.state as { values?: { ptitle: string; pline2: string; lat: string }; places?: { lat: number }[] };
    if (state.values) assert.deepEqual([scenes![looks[Object.keys(looks).find(k => /^\|*$/.test(k))!]!]!.panel.title, scenes![0]!.panel.line2], [state.values.ptitle, state.values.pline2], `${e.slug}: npm run live -- ${e.slug}`);
  }
});

test('the words of a visitor are on the lamp, and cannot be anything but words', () => {
  for (const slug of ['born', 'bridge', 'halifax', 'olivia']) {
    const lamp = unpack(file(slug)), look = Object.keys(lamp.looks)[0]!;
    const svg = drawLive(lamp, look, 'A<b onload="x">', '<b>', 'Poppins', tools);
    assert.ok(svg.startsWith('<svg') && !svg.includes('<b') && !svg.includes('NaN') && !svg.includes('#ff0000'), slug);
    assert.ok(svg.includes('font-family="Poppins"'), slug);
  }
  assert.throws(() => drawLive(file('olivia'), 'Green', 'Ada', '', 'Poppins', tools));
});

test('the second line is on the lamp, or nothing when it is empty', () => {
  const lamp = file('born'), draw = (second: string) => drawLive(lamp, Object.keys(lamp.looks)[0]!, 'Hello', second, 'Poppins', tools);
  assert.ok(draw('Ada and Bo').includes('>Ada and Bo</text>'));
  assert.ok(!draw('').includes(`>${lamp.scenes![0]!.panel.line2}</text>`));
  assert.ok(draw('خانه ما').includes('font-family="Amiri"'));
});

test('a longer name takes the place of the stars beside it', () => {
  const lamp = file('kai'), stars = (words: string) => drawLive(lamp, '', words, '', 'Poppins', tools).split('<path').length;
  assert.ok(stars('Al') >= stars('Alexandria-Marie'));
  assert.ok(stars('Al') > 3);
});
