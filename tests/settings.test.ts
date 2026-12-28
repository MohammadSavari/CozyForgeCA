import assert from 'node:assert/strict';
import test from 'node:test';
import { durationText, split } from '../src/features/settings/duration.ts';
import { fieldOf, FIELDS, KEYS } from '../src/features/settings/fields.ts';
import { readForm } from '../src/features/settings/form.ts';
import { check, clean, resolve, RULE_KEYS } from '../src/features/settings/settings.ts';
import { fill, nameAndColor } from '../src/features/settings/text.ts';

test('every starting value is valid, and texts that must mention something do', () => {
  for (const key of KEYS) {
    const f = fieldOf(key);
    assert.deepEqual(check(key, f.start), { value: f.start }, key);
    if ('needs' in f) for (const n of f.needs ?? []) assert.ok(String(f.start).includes(n), key);
  }
});

test('the order beats the product, which beats the shop', () => {
  assert.equal(resolve({}).limit, 1440);
  assert.equal(resolve({ limit: 60 }, {}, {}).limit, 60);
  assert.equal(resolve({ limit: 60 }, { limit: 120 }, {}).limit, 120);
  assert.equal(resolve({ limit: 60 }, { limit: 120 }, { limit: 180 }).limit, 180);
  assert.equal(resolve({ shopName: 'A' }, { shopName: 'B' }).shopName, 'A'); // only for the whole shop
});

test('stored values that are not valid are ignored', () => {
  assert.deepEqual(clean({ limit: 0, accent: 'red', atEnd: 'x', gone: 1, quiet: true }), { quiet: true });
  assert.deepEqual(clean(null), {});
});

test('refuses values outside the limits', () => {
  const bad: [Parameters<typeof check>[0], unknown][] = [
    ['limit', 0], ['limit', 1.5], ['limit', NaN], ['limit', '5'], ['limit', 366 * 1440], ['codeDays', -1], ['atEnd', 'toString'], ['quiet', 'on'],
    ['accent', '#12345'], ['quietFrom', '24:00'], ['zone', 'Mars/Base'], ['zone', ''], ['title', '  '], ['title', 'x'.repeat(301)], ['checklist', Array(11).fill('x')],
  ];
  for (const [key, value] of bad) assert.ok('problem' in check(key, value), `${key} ${value}`);
  assert.deepEqual(check('footer', ''), { value: '' });
});

const form = (values: Record<string, string>, own = Object.keys(values).filter(k => !k.includes(':'))) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(values)) f.set(k, v);
  for (const k of own) f.append('own', k);
  return f;
};

test('reads a form: only what was set here is kept', () => {
  assert.deepEqual(readForm(form({ limit: '1.5', 'limit:unit': 'days', atEnd: 'flag', checklist: 'a\r\n\n b ' }), 'order').changes,
    { limit: 2160, atEnd: 'flag', checklist: ['a', 'b'] });
  assert.deepEqual(readForm(form({ limit: '5', 'limit:unit': 'hours' }, []), 'order').changes, {});
  assert.deepEqual(readForm(form({ quiet: '' }), 'order').changes, { quiet: false }); // an empty box means off
  assert.deepEqual(readForm(form({ shopName: 'X' }), 'product').changes, {});
  assert.deepEqual(readForm(form({ shopName: 'X' }), 'shop').changes, { shopName: 'X' });
});

test('says what is wrong with a form', () => {
  for (const v of ['', 'abc', '0', '0.0001', '-1', '400']) assert.equal(readForm(form({ limit: v, 'limit:unit': 'days' }), 'shop').problems.length, 1, v);
  assert.equal(readForm(form({ limit: '1', 'limit:unit': 'years' }), 'shop').problems.length, 1);
  assert.match(readForm(form({ message: 'Hello' }), 'shop').warnings[0]!, /\{code\} and \{terms\}/);
  assert.match(readForm(form({ waitingApprove: 'Please look' }), 'shop').warnings[0]!, /\{deadline\}/);
});

test('small helpers', () => {
  assert.deepEqual(split(1440), { amount: 1, unit: 'days' });
  assert.deepEqual(split(90), { amount: 90, unit: 'minutes' });
  assert.equal(durationText(1440), '1 day');
  assert.equal(durationText(180), '3 hours');
  assert.equal(fill('Hi {name}, {x} {toString}', { name: '{code}' }), 'Hi {code}, {x} {toString}');
  assert.deepEqual(nameAndColor('Packed #6b3fa0'), { name: 'Packed', color: '#6b3fa0' });
  assert.deepEqual(nameAndColor('Ready to go'), { name: 'Ready to go', color: '#666666' });
  assert.ok(RULE_KEYS.includes('limit') && !RULE_KEYS.includes('title'));
  assert.equal(Object.keys(FIELDS).length, KEYS.length);
});
