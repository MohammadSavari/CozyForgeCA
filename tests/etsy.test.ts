import assert from 'node:assert/strict';
import test from 'node:test';
import { applyMigrations } from '../db/migrations.mts';
import { type Fetch, finishConnect, importReceipts, personalizationOf, readConnection, type Receipt, type Run, startConnect, sync } from '../src/features/etsy/etsy.ts';
import { readDate, readTime, readWishes } from '../src/features/orders/personalization.ts';
import { memoryDatabase } from './memory.ts';

const SECRET = 'x'.repeat(40);
const app = { key: 'key', secret: 'shared' };
const db = memoryDatabase();
await applyMigrations(db);
await db.query("update products set etsy_listing_ids = '{777}' where studio = 'map'");
const run: Run = task => task(db);

const receipt = (id: number, more: Partial<Receipt> = {}): Receipt => ({
  receipt_id: id, name: 'Sam Example', status: 'paid', is_paid: true, create_timestamp: 1_766_000_000, message_from_buyer: null,
  transactions: [{ transaction_id: id * 10, title: 'Map lamp', quantity: 1, listing_id: 777, is_digital: false, variations: [{ formatted_name: 'Personalization', formatted_value: 'Place: Ottawa' }] }],
  ...more,
});

test('personalization keeps every answer', () => {
  const item = receipt(1).transactions[0]!;
  assert.equal(personalizationOf({ ...item, variations: [
    { formatted_name: 'Base', formatted_value: 'Black' }, { formatted_name: 'Name on lamp', formatted_value: ' Emma ', question_id: 5 },
    { formatted_name: 'Photo', formatted_value: null, question_id: 6, mime_type: 'image/png' }, { formatted_name: 'Personalisation', formatted_value: 'Hi' },
  ] }, 'Thanks!'), 'Base: Black\nName on lamp: Emma\nPhoto: a file was uploaded: open the order on Etsy to see it\nHi\nMessage with the order:\nThanks!');
});

test('adds paid items once, and nothing else', async () => {
  const two = receipt(2);
  two.transactions.push({ ...two.transactions[0]!, transaction_id: 21, listing_id: 1, quantity: 3 }, { ...two.transactions[0]!, transaction_id: 22, is_digital: true });
  const all = [two, receipt(3, { is_paid: false }), receipt(4, { status: 'canceled' })];
  assert.equal(await importReceipts(db, SECRET, all), 2);
  assert.equal(await importReceipts(db, SECRET, all), 0);
  const { rows } = await db.query('select etsy_transaction_id as id, quantity, product_id is not null as known, source from orders order by 1');
  assert.deepEqual(rows, [{ id: '20', quantity: 1, known: true, source: 'etsy' }, { id: '21', quantity: 3, known: false, source: 'etsy' }]);
});

test('connects, reads every page, renews the access and remembers a problem', async () => {
  const calls: string[] = [];
  let refused = false, expires = 3600;
  const etsy: Fetch = async (input, init) => {
    const url = new URL(String(input));
    const headers = new Headers(init?.headers);
    if (url.pathname.endsWith('/oauth/token')) {
      const body = new URLSearchParams(String(init!.body));
      calls.push(`token:${body.get('grant_type')}:${body.get('refresh_token') ?? ''}`);
      if (refused) return new Response('{}', { status: 400 });
      return Response.json({ access_token: `9.a${calls.length}`, refresh_token: `r${calls.length}`, expires_in: expires });
    }
    assert.equal(headers.get('x-api-key'), 'key:shared');
    assert.match(headers.get('authorization')!, /^Bearer 9\.a/);
    if (url.pathname.endsWith('/users/me')) return Response.json({ user_id: 9, shop_id: 5 });
    if (url.pathname.endsWith('/shops/5')) return Response.json({ shop_name: 'TestShop' });
    calls.push(`receipts:${url.searchParams.get('offset')}`);
    const offset = Number(url.searchParams.get('offset'));
    return Response.json({ results: Array.from({ length: offset ? 3 : 100 }, (_, i) => receipt(1000 + offset + i)) });
  };
  const { url, verifier, state } = startConnect(app, 'https://x.example/api/etsy/callback');
  assert.ok(url.includes('code_challenge_method=S256') && url.includes(state) && !url.includes(verifier));
  expires = 60; // so the next sync has to renew it
  await finishConnect(run, SECRET, app, 'code', verifier, 'https://x.example/api/etsy/callback', etsy);
  assert.equal((await readConnection(db))!.shopName, 'TestShop');
  expires = 3600;
  assert.equal(await sync(run, SECRET, app, etsy), 103);
  assert.deepEqual(calls, ['token:authorization_code:', 'token:refresh_token:r1', 'receipts:0', 'receipts:100']);
  assert.equal(await sync(run, SECRET, app, etsy), 0);
  assert.equal(calls.filter(c => c.startsWith('token')).length, 2); // still valid
  assert.ok(!JSON.stringify((await db.query('select * from etsy_connection')).rows).includes('r2'));

  await assert.rejects(sync(run, 'y'.repeat(40), app, etsy), /AUTH_SECRET/);
  refused = true;
  assert.match((await readConnection(db))!.problem!, /AUTH_SECRET/);
  assert.equal(await sync(run, SECRET, app, etsy), 0);
  assert.equal((await readConnection(db))!.problem, null);
});

test('reads labelled lines', () => {
  assert.deepEqual(readWishes('Names: Emma & Tom\r\n2) Place: Ottawa, Canada\nSpecial date: June 12th, 2024 at 9:30 pm\nSecond line: Always: forever\nFont = Lora\nGift wrap: yes\nThanks'),
    { name: 'Emma & Tom', place: 'Ottawa, Canada', date: '2024-06-12', time: '21:30', second: 'Always: forever', font: 'Lora' });
  assert.deepEqual(readWishes('Style: Paris\nFont style: Lato'), { style: 'Paris', font: 'Lato' });
  assert.deepEqual(readWishes('Place: \nDate:\nMessage: Hi'), { message: 'Hi' }); // open lines are not answers
  assert.deepEqual(readWishes('Just make it nice'), {});
  assert.deepEqual(readWishes('Google Maps link: https://maps.app.goo.gl/abc'), { place: 'https://maps.app.goo.gl/abc' });
});

test('dates and times are only read when they are clear', () => {
  for (const [text, date] of [['2024-06-12', '2024-06-12'], ['12 June 2024', '2024-06-12'], ['the 1st of May 2020', '2020-05-01'], ['25/12/2023', '2023-12-25'], ['12/25/2023', '2023-12-25'],
    ['05/05/2021', '2021-05-05'], ['03/04/2024', null], ['31 Feb 2024', null], ['summer 2024', null], ['12 foo 2024', null]] as const) assert.equal(readDate(text), date, text);
  for (const [text, time] of [['9:30 pm', '21:30'], ['12 am', '00:00'], ['12:05 p.m.', '12:05'], ['21:07', '21:07'], ['9', null], ['25:00', null], ['13 pm', null]] as const) assert.equal(readTime(text), time, text);
});
