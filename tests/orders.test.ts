import assert from 'node:assert/strict';
import test from 'node:test';
import { applyMigrations } from '../db/migrations.mts';
import { seal, unseal } from '../src/core/secrets.ts';
import { createSession, findSession, networkOf, signIn, signInAsOwner } from '../src/features/access/accounts.ts';
import { logIn, logVisit, readLogins } from '../src/features/access/logins.ts';
import { readCode } from '../src/features/orders/codes.ts';
import { codeWorks } from '../src/features/orders/rules.ts';
import type { Changes } from '../src/features/settings/field-types.ts';
import { memoryDatabase } from './memory.ts';
import { Refused } from '../src/core/refused.ts';
import { customerApproves, customerAsksChange, customerComments, customerExtends, customerUndoes, openDesign } from '../src/features/orders/customer.ts';
import { currentDesign, readDesigns, saveDesign } from '../src/features/orders/designs.ts';
import { ordersDue, settleOrder } from '../src/features/orders/locked.ts';
import { createOrder, deleteOrder, readOrderCode, replaceCode } from '../src/features/orders/manage.ts';
import { applyToWaiting, ownerActs, ownerComments, sendDesign, setStep } from '../src/features/orders/owner.ts';
import { listOrders, orderSettings, readComments, readEvents, readOrder } from '../src/features/orders/read.ts';
import { changeAsked, stateOf } from '../src/features/orders/types.ts';

const db = memoryDatabase();
await applyMigrations(db);
const SECRET = 'x'.repeat(40);
const HOUR = 3_600_000, DAY = 24 * HOUR;
const start = new Date('2026-12-21T15:00:00Z');
const at = (ms: number) => () => new Date(start.getTime() + ms);

const input = { productId: null, customerName: 'Sam', item: '', personalization: '', note: '' };
const design = { studio: 'upload', state: { a: 1 }, widthMm: 150, heightMm: 200, texts: ['Sam'], message: '', previewKey: 'designs/1/a.png', svgKey: null, pdfKey: null };
async function order(settings: Changes = {}) {
  const id = (await createOrder(db, SECRET, input))!;
  await db.query('update orders set settings = $2 where id = $1', [id, JSON.stringify(settings)]);
  return id;
}
async function sent(settings: Changes = {}) {
  const id = await order(settings);
  const designId = await saveDesign(db, id, design);
  await sendDesign(db, id, designId, at(0));
  return { id, designId };
}
const current = async (id: string) => currentDesign(await readDesigns(db, id))!;
const kinds = async (id: string) => (await readEvents(db, id)).map(e => `${e.kind}:${e.who}`).reverse();

test('change request, new version, approval', async () => {
  const { id, designId } = await sent();
  await openDesign(db, id, at(HOUR));
  await assert.rejects(customerAsksChange(db, id, designId, '  ', at(HOUR)), /write a comment/);
  await customerAsksChange(db, id, designId, 'Bigger, please', at(2 * HOUR));
  assert.equal(stateOf((await current(id)).review), 'changes');
  assert.equal(changeAsked(await current(id), await readComments(db, id)), 'Bigger, please');
  await assert.rejects(customerApproves(db, id, designId, 1, at(3 * HOUR)), /asked for a change/);
  await settleOrder(db, id, at(9 * DAY));
  assert.equal(stateOf((await current(id)).review), 'changes');

  const second = await saveDesign(db, id, design);
  assert.equal((await current(id)).id, designId); // not sent yet
  await sendDesign(db, id, second, at(9 * DAY));
  await sendDesign(db, id, second, at(9 * DAY + HOUR)); // a second click changes nothing
  assert.equal((await current(id)).number, 2);
  assert.equal(changeAsked(await current(id), await readComments(db, id)), null); // it was for version 1
  assert.deepEqual((await current(id)).review!.deadline, at(10 * DAY)());
  await assert.rejects(customerApproves(db, id, designId, 1, at(9 * DAY)), /newer version/);
  await assert.rejects(customerApproves(db, id, second, 0, at(9 * DAY)), /tick every box/);
  await customerApproves(db, id, second, 1, at(9 * DAY));
  await customerApproves(db, id, second, 1, at(9 * DAY)); // twice
  const { review } = await current(id);
  assert.equal(review!.decision, 'approved');
  assert.equal(review!.decidedBy, 'customer');
  assert.deepEqual(await kinds(id), ['sent:owner', 'opened:customer', 'changes:customer', 'sent:owner', 'approved:customer']);
});

test('a click after the deadline loses, whoever is first', async () => {
  const { id, designId } = await sent();
  await assert.rejects(customerAsksChange(db, id, designId, 'Too late', at(DAY)), /already approved/);
  const { review } = await current(id);
  // The refused transaction would undo this in the real site, and the next read does it again.
  assert.equal(review!.decidedBy, 'auto');
  assert.deepEqual(review!.decidedAt, at(DAY)());

  const early = await sent();
  await customerAsksChange(db, early.id, early.designId, 'In time', at(DAY - 1));
  assert.equal((await current(early.id)).review!.decision, 'changes');
});

test('finds the orders whose time is up', async () => {
  const { id } = await sent();
  assert.ok(!(await ordersDue(db, at(DAY - 1)())).includes(id));
  assert.ok((await ordersDue(db, at(DAY)())).includes(id));
  await settleOrder(db, id, at(2 * DAY));
  assert.ok(!(await ordersDue(db, at(2 * DAY)())).includes(id));
});

test('settings of the order and product are used, and sent versions keep theirs', async () => {
  const { id } = await sent({ limit: 120 });
  assert.deepEqual((await current(id)).review!.deadline, at(2 * HOUR)());
  await db.query("update orders set settings = '{\"limit\": 60, \"atEnd\": \"flag\"}' where id = $1", [id]);
  await settleOrder(db, id, at(HOUR));
  assert.equal((await current(id)).review!.decision, null);
  assert.equal((await current(id)).review!.rules.atEnd, 'approve');

  await applyToWaiting(db, at(HOUR)); // a shorter time never moves the promised deadline
  assert.deepEqual((await current(id)).review!.deadline, at(2 * HOUR)());
  assert.equal((await current(id)).review!.rules.atEnd, 'flag');
  await db.query("update orders set settings = '{\"limit\": 300}' where id = $1", [id]);
  await applyToWaiting(db, at(HOUR));
  assert.deepEqual((await current(id)).review!.deadline, at(5 * HOUR)());

  const productId = (await db.query("insert into products (name, studio, settings) values ('P', 'upload', '{\"limit\": 30}') returning id::text")).rows[0]!.id as string;
  const other = (await createOrder(db, SECRET, { ...input, productId }))!;
  assert.equal((await orderSettings(db, other)).limit, 30);
});

test('extending, undoing and comments follow the settings', async () => {
  const no = await sent();
  await assert.rejects(customerExtends(db, no.id, no.designId, at(0)), /cannot be extended/);
  await customerApproves(db, no.id, no.designId, 1, at(0));
  await assert.rejects(customerUndoes(db, no.id, no.designId, at(1)), /no longer/);

  const { id, designId } = await sent({ mayExtend: true, extendBy: 60, mayUndo: true, undoFor: 10, lateComments: false, commentPauses: true, checklist: [] });
  await customerExtends(db, id, designId, at(0));
  await assert.rejects(customerExtends(db, id, designId, at(0)), /cannot be extended/);
  assert.deepEqual((await current(id)).review!.deadline, at(DAY + HOUR)());
  await customerComments(db, id, designId, 'How big is it?', at(HOUR));
  assert.equal((await current(id)).review!.paused, 'comment');
  await ownerComments(db, id, '150 mm', at(5 * HOUR));
  assert.deepEqual((await current(id)).review!.deadline, at(DAY + 5 * HOUR)());
  await customerApproves(db, id, designId, 0, at(6 * HOUR));
  await assert.rejects(customerComments(db, id, designId, 'Hi', at(6 * HOUR)), /closed/);
  await setStep(db, id, 'Engraved', at(6 * HOUR));
  await assert.rejects(customerUndoes(db, id, designId, at(6 * HOUR)), /no longer/);
  await setStep(db, id, null, at(6 * HOUR));
  await customerUndoes(db, id, designId, at(6 * HOUR + 1000));
  assert.equal((await current(id)).review!.decision, null);
});

test('no more changes than included', async () => {
  const { id, designId } = await sent({ changesMax: 1, changesAfter: 'block', changeEffect: 'run' });
  await customerAsksChange(db, id, designId, 'One', at(0));
  await assert.rejects(customerAsksChange(db, id, designId, 'Two', at(0)), /No more changes/);
});

test('what the owner can do at any time', async () => {
  const { id } = await sent();
  await ownerActs(db, id, { do: 'pause' }, at(HOUR));
  assert.equal((await current(id)).review!.paused, 'owner');
  await ownerActs(db, id, { do: 'extend', minutes: 60 }, at(HOUR));
  await ownerActs(db, id, { do: 'resume' }, at(2 * HOUR));
  assert.deepEqual((await current(id)).review!.deadline, at(DAY + 2 * HOUR)());
  await assert.rejects(ownerActs(db, id, { do: 'deadline', at: at(0)() }, at(2 * HOUR)), /future/);
  await ownerActs(db, id, { do: 'deadline', at: at(9 * DAY)() }, at(2 * HOUR));
  await ownerActs(db, id, { do: 'approve' }, at(3 * HOUR));
  await setStep(db, id, 'Packed', at(3 * HOUR));
  await ownerActs(db, id, { do: 'reopen' }, at(4 * HOUR));
  assert.equal((await readOrder(db, id))!.step, null);
  assert.deepEqual((await current(id)).review!.deadline, at(DAY + 4 * HOUR)());
  await assert.rejects(setStep(db, id, 'Packed', at(4 * HOUR)), /not approved/);
  await assert.rejects(ownerActs(db, await order(), { do: 'pause' }), /No design/);
});

test('one customer never reaches another order', async () => {
  const a = await sent(), b = await sent();
  // Actions take the order from the session, so a foreign design id is refused.
  for (const act of [customerApproves(db, a.id, b.designId, 1, at(0)), customerComments(db, a.id, b.designId, 'x', at(0)), customerAsksChange(db, a.id, b.designId, 'x', at(0))]) {
    await assert.rejects(act, Refused);
  }
  await assert.rejects(sendDesign(db, a.id, await saveDesign(db, b.id, design), at(0)), /no longer exists/);
  assert.equal((await readComments(db, b.id)).length, 0);
});

test('codes: sign in, replace, expire', async () => {
  const { id, designId } = await sent();
  const works = async (orderId: string, now = new Date()) => codeWorks((await current(orderId))?.review ?? null, now);
  const code = (await readOrderCode(db, SECRET, id))!;
  assert.match(code, /^[2-9A-HJ-NP-Z]{5}-[2-9A-HJ-NP-Z]{5}$/);
  const result = await signIn(db, SECRET, ` ${code.toLowerCase().replace('-', ' ')} `, '1.1.1.1', 30, works);
  assert.ok('token' in result);
  assert.deepEqual(await findSession(db, SECRET, result.token), { owner: false, orderId: id });
  assert.equal(await findSession(db, 'y'.repeat(40), result.token), null);

  await replaceCode(db, SECRET, id);
  assert.equal(await findSession(db, SECRET, result.token), null);
  assert.deepEqual(await signIn(db, SECRET, code, '1.1.1.1', 30, works), { problem: 'wrong' });

  await customerApproves(db, id, designId, 1, at(0));
  const next = (await readOrderCode(db, SECRET, id))!;
  const muchLater = (orderId: string) => works(orderId, at(91 * DAY)());
  assert.deepEqual(await signIn(db, SECRET, next, '1.1.1.1', 30, muchLater), { problem: 'wrong' });
  assert.equal(readCode('ABCDE-FGH'), null);
  assert.equal(await readOrderCode(db, 'y'.repeat(40), id), null);
});

test('guessing is limited per network, also for the owner', async () => {
  const works = async () => true;
  const right = (await readOrderCode(db, SECRET, await order()))!;
  for (let i = 0; i < 10; i++) assert.deepEqual(await signIn(db, SECRET, 'AAAAA-AAAAA', '2.2.2.2', 30, works), { problem: 'wrong' });
  assert.deepEqual(await signIn(db, SECRET, right, '2.2.2.2', 30, works), { problem: 'limit' });
  assert.deepEqual(await signInAsOwner(db, SECRET, 'a'.repeat(20), 'a'.repeat(20), '2.2.2.2'), { problem: 'limit' });
  assert.ok('token' in await signIn(db, SECRET, right, '3.3.3.3', 30, works));
  assert.ok('token' in await signInAsOwner(db, SECRET, 'a'.repeat(20), 'a'.repeat(20), '3.3.3.3'));
  assert.deepEqual(await signInAsOwner(db, SECRET, 'a'.repeat(20), 'b', '3.3.3.3'), { problem: 'wrong' });
  await assert.rejects(signInAsOwner(db, SECRET, 'short', 'short', '3.3.3.3'), /at least 16/);
  assert.equal(await findSession(db, SECRET, 'nonsense'), null);
  assert.deepEqual(await findSession(db, SECRET, await createSession(db, SECRET, { owner: true }, 1)), { owner: true });
});

test('sealed values cannot be read for another purpose or changed', () => {
  const sealed = seal(SECRET, 'code', 'ABC');
  assert.equal(unseal(SECRET, 'code', sealed), 'ABC');
  assert.equal(unseal(SECRET, 'etsy', sealed), null);
  sealed[sealed.length - 1]! ^= 1;
  assert.equal(unseal(SECRET, 'code', sealed), null);
});

test('the list, and deleting an order with everything in it', async () => {
  const { id, designId } = await sent();
  await customerComments(db, id, designId, 'Hello', at(0));
  await saveDesign(db, id, design);
  const listed = (await listOrders(db)).find(x => x.id === id)!;
  assert.deepEqual([listed.unread, listed.draft, listed.number], [1, true, 1]);
  await deleteOrder(db, id);
  for (const table of ['designs', 'comments', 'events']) {
    assert.equal((await db.query(`select count(*)::int as n from ${table} where order_id = $1`, [id])).rows[0]!.n, 0);
  }
  assert.equal(await readOrder(db, id), null);
  assert.equal(await readOrder(db, "1' or 1=1"), null);
});

test('one IPv6 connection counts as one network', () => {
  assert.equal(networkOf('2001:db8::1:2'), networkOf('2001:0db8:0:0:ffff::9'));
  assert.notEqual(networkOf('2001:db8:0:1::1'), networkOf('2001:db8:0:2::1'));
  assert.equal(networkOf('::ffff:192.0.2.7'), '192.0.2.7');
  assert.equal(networkOf('192.0.2.7'), '192.0.2.7');
  assert.equal(networkOf('unknown'), 'unknown');
});

test('many wrong codes elsewhere never lock the owner out, and a new admin code ends the old sessions', async () => {
  await db.query("insert into attempts (network) select decode(md5(i::text), 'hex') from generate_series(1, 50000) i");
  assert.deepEqual(await signIn(db, SECRET, 'AAAAA-AAAAA', '9.9.9.9', 30, async () => true), { problem: 'limit' });
  const result = await signInAsOwner(db, SECRET, 'a'.repeat(20), 'a'.repeat(20), '9.9.9.9');
  assert.ok('token' in result);
  assert.deepEqual(await findSession(db, SECRET, result.token, 'a'.repeat(20)), { owner: true });
  assert.equal(await findSession(db, SECRET, result.token, 'b'.repeat(20)), null);
  assert.equal(await findSession(db, SECRET, result.token), null);
  await db.query('delete from attempts');
});

test('sign-ins and visits are kept for a year, and a visit counts once in half an hour', async () => {
  await db.query('delete from logins');
  const id = (await db.query("insert into orders (customer_name, code_hash, code_sealed) values ('Log', 'log', 'log') returning id::text")).rows[0]!.id as string;
  await logIn(db, id, 'sign-in');
  await logVisit(db, id);
  assert.deepEqual((await readLogins(db, 10, id)).map(l => [l.name, l.kind]), [['Log', 'sign-in']]);
  await db.query("update logins set at = now() - interval '31 minutes'");
  await logVisit(db, id);
  assert.deepEqual((await readLogins(db, 10, id)).map(l => l.kind), ['visit', 'sign-in']);
  await db.query("update logins set at = now() - interval '2 years' where kind = 'visit'");
  await logIn(db, null, 'sign-in');
  assert.deepEqual((await readLogins(db, 10)).map(l => l.orderId), [null, id]);
});

test('without approval a design is final at once, until the owner asks for an answer', async () => {
  const { id, designId } = await sent({ needsApproval: false });
  const { review } = await current(id);
  assert.equal(stateOf(review), 'approved');
  assert.equal(review!.decidedBy, 'owner');
  assert.equal(review!.deadline, null);
  assert.deepEqual(await kinds(id), ['final:owner']);
  await openDesign(db, id, at(HOUR));
  await assert.rejects(customerAsksChange(db, id, designId, 'Bigger', at(HOUR)), /already approved/);
  await customerComments(db, id, designId, 'Thank you', at(HOUR));
  await setStep(db, id, 'Engraved', at(HOUR));

  await ownerActs(db, id, { do: 'reopen' }, at(2 * HOUR));
  assert.equal(stateOf((await current(id)).review), 'waiting');
  await customerApproves(db, id, designId, 1, at(3 * HOUR));
  assert.equal((await current(id)).review!.decidedBy, 'customer');
});

test('switching approval off leaves a waiting design to the customer', async () => {
  const { id, designId } = await sent();
  await db.query("update orders set settings = '{\"needsApproval\": false}' where id = $1", [id]);
  await applyToWaiting(db, at(HOUR));
  assert.equal(stateOf((await current(id)).review), 'waiting');
  await customerAsksChange(db, id, designId, 'Bigger', at(2 * HOUR));
  const second = await saveDesign(db, id, design);
  await sendDesign(db, id, second, at(3 * HOUR));
  assert.equal(stateOf((await current(id)).review), 'approved');
});

test('comments after approval can be closed and opened at any time', async () => {
  const { id, designId } = await sent();
  await customerApproves(db, id, designId, 1, at(HOUR));
  await customerComments(db, id, designId, 'Thank you', at(HOUR));
  await db.query("update orders set settings = '{\"lateComments\": false}' where id = $1", [id]);
  await assert.rejects(customerComments(db, id, designId, 'One more', at(HOUR)), /Comments are closed/);
  await db.query("update orders set settings = '{}' where id = $1", [id]);
  await customerComments(db, id, designId, 'One more', at(HOUR));
});
