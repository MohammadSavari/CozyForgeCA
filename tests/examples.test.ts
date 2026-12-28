import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import choices from '../studios/choices.json' with { type: 'json' };
import examples from '../studios/examples.json' with { type: 'json' };
import { STUDIOS } from '../studios/index.ts';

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

test('few choices are offered first: at most three for a lamp, with at most five options', () => {
  const main = choices.filter(c => 'main' in c && c.main);
  for (const c of main) assert.ok(c.cells.length <= 5, c.slug);
  for (const s of STUDIOS) assert.ok(main.filter(c => !c.studio || c.studio === s.slug).length <= 3, s.slug);
});

test('titles of examples are different, because customers order by title', () => {
  assert.equal(new Set(examples.map(e => e.title.toLowerCase())).size, examples.length);
});
