import assert from 'node:assert/strict';
import test from 'node:test';
import { applyMigrations } from '../db/migrations.mts';
import { limiter, queue } from '../src/core/limit.ts';
import { answersText, readDrawn, readEmail } from '../src/features/listings/buy.ts';
import { deleteListing, priceText, readListing, readListings, readPrice, saveListing, showListing } from '../src/features/listings/listings.ts';
import { createOrder } from '../src/features/orders/manage.ts';
import { readWishes } from '../src/features/orders/personalization.ts';
import { readDrawn as storedDrawn, readOrder } from '../src/features/orders/read.ts';
import { readOpen, shopSettings, storeOpen, storeSettings } from '../src/features/settings/store.ts';
import { memoryDatabase } from './memory.ts';

const db = memoryDatabase();
await applyMigrations(db);
const listing = { productId: '1', title: 'Map lamp', priceCents: 3499, description: 'x', highlights: ['a', 'b "c"'], ask: '', photos: [], active: false };

test('nothing is open for visitors until the owner opens it', async () => {
  assert.deepEqual(readOpen(await shopSettings(db)), []);
  await storeOpen(db, ['map', 'shop']);
  assert.deepEqual(readOpen(await shopSettings(db)), ['map', 'shop']);
  await storeSettings(db, 'shop', '', ['shop'], { shopTitle: 'Lamps' }); // other settings leave it alone
  assert.deepEqual(readOpen(await shopSettings(db)), ['map', 'shop']);
  await storeOpen(db, []);
  assert.deepEqual(readOpen(await shopSettings(db)), []);
  assert.deepEqual(readOpen({ _open: 'map' }), []);
});

test('listings are saved, hidden at first, and deleted', async () => {
  const id = (await saveListing(db, null, listing))!;
  assert.deepEqual(await readListing(db, id), { id, studio: 'map', ...listing });
  await saveListing(db, id, { ...listing, title: 'New', photos: ['designs/listing-1/a.webp'] });
  await showListing(db, id, true);
  assert.deepEqual((await readListings(db)).map(l => [l.title, l.active, l.photos.length]), [['New', true, 1]]);
  assert.equal(await saveListing(db, '999', listing), null);
  await deleteListing(db, id);
  assert.equal(await readListing(db, id), null);
  assert.equal(await readListing(db, 'x'), null);
});

test('prices', () => {
  for (const [text, cents] of [['35', 3500], ['34.99', 3499], ['34,9', 3490], ['$ 5', 500], ['', null], ['-1', null], ['1.234', null], ['abc', null]] as const) assert.equal(readPrice(text), cents, text);
  assert.equal(priceText(123405, 'CAD'), '$1,234.05 CAD');
});

test('an order from the shop page keeps the contact, the number and the design', async () => {
  const drawn = readDrawn('{"values":{"radio:art":"map","pw":"150"},"places":[{"lat":45.4,"lon":-75.7,"name":"Here"}],"act":0,"pinEmo":["❤","❤"]}', 'map');
  const personalization = answersText([['Style', ''], ['Message', ' Hi\nDate: 2020-01-01 '], ['Place', 'Ottawa']], 'Thanks', false);
  assert.equal(personalization, 'Message: Hi Date: 2020-01-01\nPlace: Ottawa\nThanks');
  assert.deepEqual(readWishes(personalization), { message: 'Hi Date: 2020-01-01', place: 'Ottawa' });
  const id = (await createOrder(db, 'x'.repeat(40), { productId: '1', customerName: 'Sam', item: 'i', personalization, note: '' }, undefined, { quantity: 2, contact: 'sam@example.com', drawn }))!;
  const o = (await readOrder(db, id))!;
  assert.deepEqual([o.source, o.quantity, o.contact], ['shop', 2, 'sam@example.com']);
  assert.deepEqual(await storedDrawn(db, id), drawn);
});

test('a design from a stranger is refused unless it is plain data', () => {
  assert.equal(readDrawn('', 'map'), null);
  for (const bad of ['x', '[]', 'null', '1', '{"__proto__":{"a":1}}', '{"a b":1}', '{"a":[[[[[1]]]]]}', `{"a":"${'x'.repeat(8001)}"}`, `{"a":[${'1,'.repeat(20)}1]}`]) assert.throws(() => readDrawn(bad, 'map'), /could not be read/, bad.slice(0, 40));
  assert.throws(() => readDrawn('{"a":1}', null), /could not be read/);
});

test('email addresses', () => {
  assert.equal(readEmail(' sam@example.com '), 'sam@example.com');
  for (const bad of ['', 'sam', 'sam@x', 'a b@example.com', 'a@example.com\nBcc: b@example.com', '<a@example.com>']) assert.throws(() => readEmail(bad), /email/, bad);
});

test('limits: for each visitor, for all, and they end', () => {
  const allowed = limiter(2, 3, 1000);
  assert.deepEqual([allowed('a', 0), allowed('a', 1), allowed('a', 2), allowed('b', 3), allowed('b', 4), allowed('a', 1001)], [true, true, false, true, false, true]);
});

test('only a few jobs run at once, and too many are turned away', async () => {
  const run = queue(1, 1);
  let now = 0, most = 0;
  const job = async () => { most = Math.max(most, ++now); await new Promise(r => setTimeout(r, 5)); now--; return 'done'; };
  assert.deepEqual(await Promise.all([run(job), run(job), run(job)]), ['done', 'done', null]);
  await assert.rejects(run(() => Promise.reject(new Error('broken'))), /broken/);
  assert.equal(await run(job), 'done');
  assert.equal(most, 1);
});
