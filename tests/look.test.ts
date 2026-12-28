import assert from 'node:assert/strict';
import test from 'node:test';
import { contrast, textOn } from '../src/features/settings/contrast.ts';
import { resolve } from '../src/features/settings/settings.ts';

test('the colours that a new shop starts with are easy to read', () => {
  const s = resolve({});
  for (const [name, text, behind] of [
    ['text on the page', s.ink, s.background], ['text in a box', s.ink, s.surface], ['links on the page', s.accent, s.background],
    ['the main button', textOn(s.action), s.action], ['what is chosen', textOn(s.accent), s.accent], ['light on the dark', s.glow, s.stage],
  ] as const) assert.ok(contrast(text, behind) >= 4.5, `${name}: ${contrast(text, behind).toFixed(1)}`);
  // It must stand out from every place that it can be on.
  assert.ok(contrast(s.action, s.stage) > 7);
  assert.notEqual(s.action, s.accent);
});

test('contrast is measured as WCAG does', () => {
  assert.equal(contrast('#000000', '#ffffff'), 21);
  assert.equal(contrast('#123456', '#123456'), 1);
});
