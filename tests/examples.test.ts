import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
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
