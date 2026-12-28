import assert from 'node:assert/strict';
import test from 'node:test';
import type { Changes } from '../src/features/settings/field-types.ts';
import { resolve } from '../src/features/settings/settings.ts';
import * as r from '../src/features/orders/rules.ts';

const HOUR = 3_600_000, DAY = 24 * HOUR;
const at = (iso: string) => new Date(iso);
const later = (d: Date, ms: number) => new Date(d.getTime() + ms);
const now = at('2026-12-21T15:00:00Z'); // a Monday, 10:00 in Toronto
const sent = (changes: Changes = {}, when = now) => r.send(resolve(changes), when, null);

test('approves itself exactly at the deadline, even if never opened', () => {
  const v = sent();
  assert.deepEqual(v.deadline, later(now, DAY));
  assert.equal(r.settle(v, later(now, DAY - 1)).decision, null);
  for (const ms of [DAY, DAY + 5 * HOUR]) {
    const done = r.settle(v, later(now, ms));
    assert.equal(done.decision, 'approved');
    assert.equal(done.decidedBy, 'auto');
    assert.deepEqual(done.decidedAt, later(now, DAY));
  }
});

test('only flags it when set so', () => {
  const v = r.settle(sent({ atEnd: 'flag' }), later(now, DAY));
  assert.equal(v.decision, 'expired');
  assert.ok(r.isOpen(v));
  assert.equal(r.approve(v, 'customer', later(now, 2 * DAY)).decision, 'approved');
});

test('never opened: flag, or wait and give the full time on opening', () => {
  assert.equal(r.settle(sent({ unopened: 'flag' }), later(now, DAY)).decision, 'expired');
  const opened = r.open(sent({ unopened: 'flag' }), later(now, HOUR));
  assert.equal(r.settle(opened, later(now, DAY)).decision, 'approved');

  const waiting = r.settle(sent({ unopened: 'wait' }), later(now, 3 * DAY));
  assert.equal(waiting.decision, null);
  assert.deepEqual(r.open(waiting, later(now, 3 * DAY)).deadline, later(now, 4 * DAY));
});

test('can start when first opened, once', () => {
  const v = sent({ startsAt: 'opened', limit: 120 });
  assert.equal(v.deadline, null);
  assert.equal(r.settle(v, later(now, 99 * DAY)).decision, null);
  const opened = r.open(v, later(now, 5 * DAY));
  assert.deepEqual(opened.deadline, later(now, 5 * DAY + 2 * HOUR));
  assert.deepEqual(r.open(opened, later(now, 5 * DAY + HOUR)), opened);
});

test('a change request stops, pauses or keeps the time', () => {
  const t = later(now, 6 * HOUR);
  const stopped = r.askChange(sent(), t);
  assert.equal(stopped.decision, 'changes');
  assert.equal(r.settle(stopped, later(now, 9 * DAY)).decision, 'changes');
  assert.equal(r.isOpen(stopped), false);

  const paused = r.askChange(sent({ changeEffect: 'pause' }), t);
  assert.equal(paused.paused, 'changes');
  assert.equal(r.settle(paused, later(now, 9 * DAY)).decision, null);
  assert.deepEqual(r.resume(paused, later(now, 2 * DAY)).deadline, later(now, 2 * DAY + 18 * HOUR));
  assert.equal(r.approve(paused, 'customer', t).decision, 'approved');

  assert.equal(r.settle(r.askChange(sent({ changeEffect: 'run' }), t), later(now, DAY)).decision, 'approved');
});

test('a comment pauses only when set so, and an answer resumes', () => {
  const t = later(now, 4 * HOUR);
  assert.equal(r.comment(sent(), t).paused, null);
  const v = r.comment(sent({ commentPauses: true }), t);
  assert.equal(v.paused, 'comment');
  assert.deepEqual(r.answer(v, later(now, DAY)).deadline, later(now, DAY + 20 * HOUR));
  assert.equal(r.answer(r.pause(sent(), 'owner', t), t).paused, 'owner'); // the owner's own pause stays
});

test('a new version gets the full time, its own, or what was left', () => {
  const t = later(now, 6 * HOUR);
  const before = r.askChange(sent(), t);
  const next = later(now, 5 * DAY);
  const limit = (changes: Changes) => r.send(resolve(changes), next, before).limitMs;
  assert.equal(limit({}), DAY);
  assert.equal(limit({ nextVersion: 'own', nextLimit: 180 }), 3 * HOUR);
  assert.equal(limit({ nextVersion: 'left' }), 18 * HOUR);
  const barely = r.askChange(sent(), later(now, DAY - 60_000));
  assert.equal(r.send(resolve({ nextVersion: 'left' }), next, barely).limitMs, HOUR);
  const expired = r.settle(sent({ atEnd: 'flag' }), later(now, DAY));
  assert.equal(r.send(resolve({ nextVersion: 'left' }), next, expired).limitMs, DAY);
});

test('included changes', () => {
  assert.equal(r.mayAskChange(sent(), 50), 'yes');
  assert.equal(r.mayAskChange(sent({ changesMax: 2 }), 1), 'yes');
  assert.equal(r.mayAskChange(sent({ changesMax: 2 }), 2), 'extra');
  assert.equal(r.mayAskChange(sent({ changesMax: 2, changesAfter: 'block' }), 2), 'no');
  assert.equal(r.mayAskChange(r.approve(sent(), 'customer', now), 0), 'no');
});

test('extending and undoing', () => {
  assert.equal(r.mayExtend(sent()), false);
  const v = sent({ mayExtend: true });
  assert.equal(r.mayExtend(v), true);
  assert.equal(r.mayExtend({ ...v, extended: true }), false);
  assert.deepEqual(r.extend(v, DAY, later(now, HOUR)).deadline, later(now, 2 * DAY));
  const expired = r.settle(sent({ atEnd: 'flag' }), later(now, 3 * DAY));
  assert.deepEqual(r.extend(expired, DAY, later(now, 3 * DAY)).deadline, later(now, 4 * DAY));

  assert.equal(r.undoUntil(r.approve(sent(), 'customer', now)), null);
  const undoable = sent({ mayUndo: true, undoFor: 30 });
  assert.deepEqual(r.undoUntil(r.approve(undoable, 'customer', now)), later(now, HOUR / 2));
  assert.equal(r.undoUntil(r.approve(undoable, 'owner', now)), null);
});

test('the code stops working some days after approval', () => {
  const done = r.approve(sent({ codeDays: 10 }), 'customer', now);
  assert.equal(r.codeWorks(done, later(now, 10 * DAY - 1)), true);
  assert.equal(r.codeWorks(done, later(now, 10 * DAY)), false);
  assert.equal(r.codeWorks(r.approve(sent({ codeDays: 0 }), 'customer', now), later(now, 9999 * DAY)), true);
  assert.equal(r.codeWorks(null, now), true);
});

test('weekends do not count', () => {
  const rules = resolve({ skipWeekends: true });
  const friday = at('2026-12-18T20:00:00Z'); // 15:00
  assert.deepEqual(r.addTime(friday, DAY, rules), at('2026-12-21T20:00:00Z')); // Monday 15:00
  assert.deepEqual(r.addTime(at('2026-12-19T18:00:00Z'), HOUR, rules), at('2026-12-21T06:00:00Z')); // from Saturday: Monday 01:00
  assert.equal(r.timeBetween(friday, at('2026-12-21T20:00:00Z'), rules), DAY);
  assert.deepEqual(r.addTime(now, HOUR, rules), later(now, HOUR));
});

test('never ends in quiet hours, nor on a weekend after them', () => {
  const rules = resolve({ quiet: true });
  assert.deepEqual(r.addTime(at('2026-12-21T04:00:00Z'), DAY, rules), at('2026-12-22T13:00:00Z')); // 23:00 -> 08:00 the next day
  assert.deepEqual(r.addTime(at('2026-12-21T08:00:00Z'), DAY, rules), at('2026-12-22T13:00:00Z')); // 03:00 -> 08:00 the same day
  assert.deepEqual(r.addTime(at('2026-12-21T13:00:00Z'), DAY, rules), at('2026-12-22T13:00:00Z')); // exactly 08:00 stays
  const both = resolve({ quiet: true, skipWeekends: true });
  assert.deepEqual(r.addTime(at('2026-12-18T03:30:00Z'), DAY, both), at('2026-12-21T13:00:00Z')); // Friday 22:30 -> Monday 08:00
  const day = resolve({ quiet: true, quietFrom: '12:00', quietTo: '13:30' });
  assert.deepEqual(r.addTime(at('2026-12-21T17:15:00Z'), DAY, day), at('2026-12-22T18:30:00Z'));
});

test('clock changes', () => {
  // Toronto: 2027-03-14 02:00 becomes 03:00, 2026-11-01 02:00 becomes 01:00.
  const rules = resolve({ skipWeekends: true, quiet: true });
  assert.deepEqual(r.addTime(at('2027-03-12T22:00:00Z'), DAY, rules), at('2027-03-15T21:00:00Z')); // Friday 17:00 -> Monday 17:00
  assert.deepEqual(r.addTime(at('2026-10-30T21:00:00Z'), DAY, rules), at('2026-11-02T22:00:00Z'));
  assert.equal(new Date(r.fromLocal(Date.UTC(2027, 2, 14, 2, 30), 'America/Toronto')).toISOString().slice(0, 13), '2027-03-14T07');
  assert.equal(r.fromLocal(Date.UTC(2026, 6, 1, 12), 'Asia/Kolkata'), Date.UTC(2026, 6, 1, 6, 30));
});
