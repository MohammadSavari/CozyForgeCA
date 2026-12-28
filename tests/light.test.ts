import assert from 'node:assert/strict';
import test from 'node:test';
import { FIRST, glowOf, madeWith, relight } from '../src/features/studios/light.ts';

const usual = '#ffecd1';

test('a design follows the settings, unless it has a light of its own', () => {
  assert.equal(glowOf(null, usual), usual);
  assert.equal(glowOf({ glow: '#ffcf94' }, usual), usual); // the old standard colour
  assert.equal(glowOf({ glow: '#ff6a5a' }, usual), '#ff6a5a'); // from before the choice was kept
  assert.equal(glowOf({ glow: '#ff6a5a', ownGlow: false }, usual), usual);
  assert.equal(glowOf({ glow: '#ffcf94', ownGlow: true }, usual), '#ffcf94');
  assert.equal(madeWith(null), null);
  assert.deepEqual(madeWith({ glow: '#ffcf94' }), FIRST);
});

test('the dark, the light and the engraving take the new colours', () => {
  // Dark, light, and the engraving (55 % light, 45 % white), as python/laser.py makes them.
  const pixels = new Uint8Array([20, 17, 13, 255, 255, 207, 148, 255, 255, 229, 196, 128]);
  assert.ok(relight(pixels, FIRST, { glow: '#6fb4ff', back: '#000000' }));
  const want = [0, 0, 0, 255, 111, 180, 255, 255, 176, 214, 255, 128];
  pixels.forEach((p, i) => assert.ok(Math.abs(p - want[i]!) <= 2, `${i}: ${p}, not ${want[i]}`));
  assert.ok(!relight(pixels, { glow: '#ffcf94', back: '#ffffff' }, FIRST));
});
