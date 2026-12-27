import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { STUDIOS } from '../studios/index.ts';

test('every design page exists and has its own address', () => {
  assert.equal(new Set(STUDIOS.map(s => s.slug)).size, STUDIOS.length);
  for (const s of STUDIOS) assert.ok(existsSync(`studios/${s.page.split('?')[0]}`), s.page);
});

test('design pages have no scripts inside the page, which the site would block', () => {
  for (const folder of readdirSync('studios', { withFileTypes: true }).filter(f => f.isDirectory() && existsSync(`studios/${f.name}/index.html`))) {
    const page = readFileSync(`studios/${folder.name}/index.html`, 'utf8');
    assert.doesNotMatch(page, /<script(?![^>]*\ssrc=)/i, folder.name);
    assert.doesNotMatch(page, /\son[a-z]+="/i, folder.name);
  }
});

test('every font is there with its licence', () => {
  const groups = JSON.parse(readFileSync('fonts/fonts.json', 'utf8')) as Record<string, Record<string, string>>;
  for (const file of Object.values(groups).flatMap(g => Object.values(g))) assert.ok(existsSync(`fonts/${file}`), file);
  assert.ok(readdirSync('fonts').some(f => f.startsWith('OFL')));
});
