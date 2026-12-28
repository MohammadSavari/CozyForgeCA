import assert from 'node:assert/strict';
import test from 'node:test';
import { gzipSync, gunzipSync } from 'node:zlib';
import { dump, LEFT_OUT, restore, SAVED } from '../db/dump.mts';
import { applyMigrations } from '../db/migrations.mts';
import { backupName, backupTime, isExpired } from '../db/storage.mts';
import { createSession } from '../src/features/access/accounts.ts';
import { memoryDatabase } from './memory.ts';
import { customerComments } from '../src/features/orders/customer.ts';
import { saveDesign } from '../src/features/orders/designs.ts';
import { createOrder, readOrderCode } from '../src/features/orders/manage.ts';
import { sendDesign } from '../src/features/orders/owner.ts';

const SECRET = 'x'.repeat(40);
const source = memoryDatabase();
await applyMigrations(source);
await source.query("update products set name = 'Map é ❤' where position = 1");
await source.query("insert into settings (data) values ('{\"limit\": 60}')");
const id = (await createOrder(source, SECRET, { productId: '1', customerName: 'Zoë\t"x"', item: '', personalization: 'a\nb', note: '' }))!;
const designId = await saveDesign(source, id, { studio: 'map', state: { x: [1, null] }, widthMm: 1.5, heightMm: 2, texts: ['a', 'b "c"'], message: '', previewKey: 'designs/1/a.png', svgKey: null, pdfKey: null });
await sendDesign(source, id, designId);
await customerComments(source, id, designId, 'Hi');
await createSession(source, SECRET, { owner: true }, 1);
const file = await dump(source);

test('every table is either saved or left out on purpose', async () => {
  const { rows } = await source.query("select table_name as name from information_schema.tables where table_schema = 'public'");
  assert.deepEqual(rows.map(r => r.name).sort(), [...SAVED, ...LEFT_OUT].sort());
  assert.ok(!gunzipSync(file).includes('is_owner'));
});

test('a restored database holds the same data, and codes still work', async () => {
  const copy = memoryDatabase();
  await restore(copy, file);
  for (const table of SAVED) {
    const all = `select to_jsonb(t)::text as row from ${table} t order by 1`;
    assert.deepEqual((await copy.query(all)).rows, (await source.query(all)).rows, table);
  }
  assert.equal(await readOrderCode(copy, SECRET, id), await readOrderCode(source, SECRET, id));
  assert.equal(await createOrder(copy, SECRET, { productId: null, customerName: 'New', item: '', personalization: '', note: '' }), '2');
});

test('refuses to restore over existing tables or from a damaged file', async () => {
  await assert.rejects(restore(source, file), /not empty/);
  await assert.rejects(restore(memoryDatabase(), gzipSync('settings\t[]\n')), /incomplete/);
  await assert.rejects(restore(memoryDatabase(), file.subarray(0, 50)));
});

test('only backups older than 30 days expire', () => {
  const made = new Date('2026-12-24T08:00:00.123Z');
  const name = backupName(made);
  const day = 86_400_000;
  assert.equal(backupTime(name), made.getTime());
  assert.equal(isExpired(name, made.getTime() + 30 * day), false);
  assert.equal(isExpired(name, made.getTime() + 31 * day), true);
  assert.equal(isExpired('designs/1/a.png', Infinity), false);
});
