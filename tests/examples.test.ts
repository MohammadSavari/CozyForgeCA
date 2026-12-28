import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import choices from '../studios/choices.json' with { type: 'json' };
import examples from '../studios/examples.json' with { type: 'json' };
import { readWishes } from '../src/features/orders/personalization.ts';
import { fontsFor, mixed, orderText, SECOND } from '../src/features/studios/choosing.ts';
import { FEEL, FIRST_FONTS, MOMENTS, STUDIOS } from '../studios/index.ts';

test('every example has a design page, settings and both pictures', () => {
  assert.equal(new Set(examples.map(e => e.slug)).size, examples.length);
  for (const e of examples) {
    assert.ok(STUDIOS.some(s => s.slug === e.studio), e.slug);
    assert.ok(e.title && e.text && e.state && e.width > 0 && e.height > 0, e.slug);
    for (const end of ['', '-small']) assert.ok(existsSync(new URL(`../studios/examples/${e.slug}${end}.webp`, import.meta.url)), e.slug + end);
  }
});

test('every picture of choices is there and shows all options', () => {
  const fonts = Object.values(JSON.parse(readFileSync('fonts/fonts.json', 'utf8')) as Record<string, object>).flatMap(g => Object.keys(g));
  const page = readFileSync('studios/map-sky/index.html', 'utf8');
  assert.equal(new Set(choices.map(c => c.slug)).size, choices.length);
  for (const c of choices) {
    assert.ok(!c.studio || STUDIOS.some(s => s.slug === c.studio), c.slug);
    assert.ok(c.title && c.width > 0 && c.height > 0 && existsSync(new URL(`../studios/choices/${c.slug}.webp`, import.meta.url)), c.slug);
    if (!('field' in c)) continue;
    const list = new RegExp(`<select id="${c.field}"[^>]*>(.*?)</select>`, 's').exec(page)?.[1];
    const values = c.field === 'font' ? fonts : list ? [...list.matchAll(/<option value="([^"]*)"/g)].map(m => m[1]) : [...page.matchAll(new RegExp(`name="${c.field}"[^>]* value="([^"]*)"`, 'g'))].map(m => m[1]);
    // "auto" is not a look of its own.
    assert.deepEqual(c.cells.map(cell => Object.values(cell.values)[0]).sort(), values.filter(v => v !== 'auto').sort(), `${c.slug}: run npm run choices`);
  }
});

test('visitors get few choices: a font and at most two more for a lamp, with at most five options', () => {
  const main = choices.filter(c => 'main' in c && c.main);
  for (const c of main) assert.ok(c.cells.length <= 5, c.slug);
  for (const s of STUDIOS) assert.ok(main.filter(c => ('for' in c && c.for ? c.for : [c.studio]).includes(s.slug)).length <= 2, s.slug);
  assert.ok(MOMENTS.length <= 5);
  for (const m of MOMENTS) assert.ok(m.occasions.length <= 5, m.slug);
  const occasions = MOMENTS.flatMap(m => m.occasions), names = [...MOMENTS, ...occasions].map(o => o.slug);
  assert.equal(new Set(names).size, names.length); // both are used in ?for=
  for (const o of occasions) assert.ok(o.cue && examples.filter(e => e.occasion === o.slug).length >= 3, o.slug);
  for (const e of examples) assert.ok(occasions.some(o => o.slug === e.occasion), e.slug);
});

test('every font has a feeling and can be shown to visitors', () => {
  const fonts = Object.values(JSON.parse(readFileSync('fonts/fonts.json', 'utf8')) as Record<string, Record<string, string>>).flatMap(g => Object.entries(g));
  const css = readFileSync('src/app/styles/fonts.css', 'utf8');
  for (const [name, file] of fonts) assert.ok(FEEL[name] && css.includes(`fonts/${file}"`) && css.includes(`[data-font="${name}"]`), name);
  assert.equal(new Set(Object.values(FEEL)).size, fonts.length);
  for (const f of FIRST_FONTS) assert.ok(FEEL[f], f);
  assert.deepEqual(fontsFor('Pacifico', 'Emma', FIRST_FONTS), ['Pacifico', 'Great Vibes', 'Crimson Text', 'Poppins', 'Kaushan Script']);
  assert.deepEqual(fontsFor('Lobster', 'خانه ما', FIRST_FONTS), ['Amiri']);
});

test('the text for an order is understood by the design page', () => {
  for (const s of STUDIOS) {
    const text = orderText('Paris', s.asks, ' Emma ', ' 12 June ', 'Poppins', [['Moon', 'Without a moon']]);
    assert.deepEqual(readWishes(text), { style: 'Paris', [s.asks[0]!.toLowerCase()]: 'Emma', ...(s.asks.includes(SECOND) && { second: '12 June' }), font: 'Poppins' }, s.slug);
    for (const a of s.asks) assert.equal(Object.keys(readWishes(`${a}: ${a === 'Time' ? '21:30' : '12 June 2024'}`)).length, 1, a);
  }
});

test('the first examples are of different kinds', () => {
  assert.deepEqual(mixed([['a', 1], ['a', 2], ['b', 3]].map(([studio, n]) => ({ studio: String(studio), n }))).map(e => e.n), [1, 3, 2]);
  assert.deepEqual(mixed([1, 1, 2].map((o, n) => ({ studio: 'map', o, n })), e => String(e.o)).map(e => e.n), [0, 2, 1]);
  assert.deepEqual(mixed([]), []);
});

test('the first three lamps of every occasion are at home in Canada', () => {
  const inCanada = (p: { lat: number; lon: number }) => p.lat > 41.7 && p.lon > -141 && p.lon < -52;
  for (const o of MOMENTS.flatMap(m => m.occasions)) {
    for (const e of mixed(examples.filter(x => x.occasion === o.slug)).slice(0, 3)) {
      const places = 'places' in e.state ? e.state.places as { lat: number; lon: number }[] : [];
      assert.ok(!places.length || places.some(inCanada), `${o.slug}: ${e.slug}`);
    }
  }
});

test('titles of examples are different, because customers order by title', () => {
  assert.equal(new Set(examples.map(e => e.title.toLowerCase())).size, examples.length);
});
