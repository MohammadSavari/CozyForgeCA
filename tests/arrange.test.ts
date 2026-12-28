import assert from 'node:assert/strict';
import test from 'node:test';
import { applyMigrations } from '../db/migrations.mts';
import { shopSettings, storeExamples, storeLogo, storeSettings } from '../src/features/settings/store.ts';
import { arrange, checkArranged, readArranged } from '../src/features/studios/arrange.ts';
import { memoryDatabase } from './memory.ts';

const all = ['a', 'b', 'c', 'd'].map(slug => ({ slug }));
const slugs = (order: string[]) => arrange(all, { order, hidden: [] }).map(e => e.slug).join('');

test('templates follow the chosen order, and new ones come last', () => {
  assert.equal(slugs([]), 'abcd');
  assert.equal(slugs(['c', 'gone', 'a']), 'cabd');
  assert.deepEqual(readArranged({ order: ['a', 1], hidden: 'x' }), { order: ['a'], hidden: [] });
  assert.deepEqual(checkArranged(all, ['b', 'b', 'x', 'a'], ['x', 'd']), { order: ['b', 'a'], hidden: ['d'] });
});

test('the order stays when settings or the logo are saved, and the reverse', async () => {
  const db = memoryDatabase();
  await applyMigrations(db);
  await storeExamples(db, { order: ['b'], hidden: ['a'] });
  await storeSettings(db, 'shop', '', ['light'], { glow: '#ff0000' });
  await storeLogo(db, 'logo.png');
  await storeExamples(db, { order: ['c'], hidden: [] });
  assert.deepEqual(await shopSettings(db), { glow: '#ff0000', _logo: 'logo.png', _examples: { order: ['c'], hidden: [] } });
});
