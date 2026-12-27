'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { setting } from '../../../db/connect.mts';
import type { Database } from '../../../db/migrations.mts';
import { deleteFolder } from '../../../db/storage.mts';
import type { Answer } from '@/components/action-form';
import { signInAsOwner } from '@/lib/accounts';
import { OWNER_COOKIE } from '@/lib/cookie';
import { db, transaction } from '@/lib/db';
import * as orders from '@/lib/orders';
import { fromLocal } from '@/lib/rules';
import { authSecret, networkAddress, requireOwner, shop, startSession } from '@/lib/session';
import { GROUPS, readForm, type Group } from '@/lib/settings';
import { STUDIOS } from '../../../studios/index';

const field = (form: FormData, name: string, max = 10_000) => {
  const value = form.get(name);
  return typeof value === 'string' ? value.slice(0, max) : '';
};

export async function signInOwner(_: Answer, form: FormData): Promise<Answer> {
  const address = await networkAddress();
  const result = await transaction(t => signInAsOwner(t, authSecret(), setting('ADMIN_CODE'), field(form, 'code', 300), address));
  if ('problem' in result) return { problem: result.problem === 'limit' ? 'Too many wrong codes. Try again in an hour.' : 'That code is not right.' };
  await startSession(OWNER_COOKIE, result.token, 30);
  redirect('/admin');
}

// Every device signs in again, this one too.
export async function signOutEverywhere(): Promise<Answer> {
  await requireOwner();
  await db().query('delete from sessions where is_owner');
  redirect('/admin/sign-in');
}

async function act(task: (t: Database) => Promise<void>): Promise<Answer> {
  await requireOwner();
  try {
    await transaction(task);
  } catch (error) {
    if (!(error instanceof orders.Refused)) throw error;
    revalidatePath('/admin', 'layout');
    return { problem: error.message };
  }
  revalidatePath('/admin', 'layout');
  return {};
}

const orderInput = (form: FormData): orders.OrderInput => ({
  productId: field(form, 'product') || null, customerName: field(form, 'customerName'), item: field(form, 'item'),
  personalization: field(form, 'personalization'), note: field(form, 'note'),
});

export async function addOrder(_: Answer, form: FormData): Promise<Answer> {
  let id: string | null = null;
  const answer = await act(async t => { id = await orders.createOrder(t, authSecret(), orderInput(form)); });
  if (id) redirect(`/admin/orders/${id}`);
  return answer;
}

export async function changeOrder(_: Answer, form: FormData): Promise<Answer> {
  const answer = await act(t => orders.updateOrder(t, field(form, 'order'), orderInput(form)));
  return answer.problem ? answer : { done: 'Saved.' };
}

export async function removeOrder(_: Answer, form: FormData): Promise<Answer> {
  const id = field(form, 'order');
  const answer = await act(async t => {
    if (!(await orders.readOrder(t, id))) throw new orders.Refused('This order no longer exists.');
    await orders.deleteOrder(t, id);
  });
  if (answer.problem) return answer;
  await deleteFolder(`designs/${id}/`);
  redirect('/admin');
}

export async function newCode(_: Answer, form: FormData): Promise<Answer> {
  const answer = await act(t => orders.replaceCode(t, authSecret(), field(form, 'order')));
  return answer.problem ? answer : { done: 'The old code no longer works. Send the customer the new message.' };
}

export async function send(_: Answer, form: FormData): Promise<Answer> {
  return act(t => orders.sendDesign(t, field(form, 'order'), field(form, 'design')));
}

export async function answer(_: Answer, form: FormData): Promise<Answer> {
  return act(t => orders.ownerComments(t, field(form, 'order'), field(form, 'body')));
}

export async function chooseStep(_: Answer, form: FormData): Promise<Answer> {
  return act(t => orders.setStep(t, field(form, 'order'), field(form, 'step') || null));
}

const UNITS: Record<string, number> = { minutes: 1, hours: 60, days: 1440 };

export async function control(_: Answer, form: FormData): Promise<Answer> {
  await requireOwner();
  const what = field(form, 'do');
  let action: orders.OwnerAction;
  if (what === 'extend') {
    action = { do: 'extend', minutes: Math.round(Number(field(form, 'amount')) * (UNITS[field(form, 'unit')] ?? NaN)) };
  } else if (what === 'deadline') {
    const m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)/.exec(field(form, 'at'));
    if (!m) return { problem: 'Enter a date and time.' };
    const [y, mo, d, h, mi] = m.slice(1).map(Number) as [number, number, number, number, number];
    action = { do: 'deadline', at: new Date(fromLocal(Date.UTC(y, mo - 1, d, h, mi), (await shop()).zone)) };
  } else if (what === 'pause' || what === 'resume' || what === 'approve' || what === 'reopen') {
    action = { do: what };
  } else {
    return { problem: 'Choose what to do.' };
  }
  return act(t => orders.ownerActs(t, field(form, 'order'), action));
}

/* ---------- settings ---------- */

const saved = (problems: string[], warnings: string[]): Answer =>
  problems.length ? { problem: `Not saved. ${problems.join(' ')}` } : { done: ['Saved.', ...warnings.map(w => `Careful: ${w}`)].join(' ') };

// Each settings page holds some groups. The others, and the logo, stay as they are.
export async function saveSettings(_: Answer, form: FormData): Promise<Answer> {
  const level = field(form, 'level'), id = field(form, 'id');
  const groups = form.getAll('group').filter((g): g is Group => typeof g === 'string' && Object.hasOwn(GROUPS, g));
  if (level !== 'shop' && level !== 'product' && level !== 'order') return { problem: 'Unknown settings.' };
  const { changes, problems, warnings } = readForm(form, level, groups);
  if (problems.length) return saved(problems, []);
  const { FIELDS } = await import('@/lib/settings');
  const answer = await act(async t => {
    const table = { shop: 'settings', product: 'products', order: 'orders' }[level];
    const column = level === 'shop' ? 'data' : 'settings';
    if (level === 'shop') await t.query('insert into settings default values on conflict do nothing');
    const where = level === 'shop' ? '' : 'where id = $1';
    const { rows } = await t.query(`select ${column} as data from ${table} ${where} for update`, level === 'shop' ? [] : [id]);
    if (!rows.length) throw new orders.Refused('This no longer exists.');
    const kept = Object.fromEntries(Object.entries(rows[0]!.data as object)
      .filter(([key]) => !Object.hasOwn(FIELDS, key) || !groups.includes(FIELDS[key as keyof typeof FIELDS].group)));
    const data = JSON.stringify({ ...kept, ...changes });
    await t.query(`update ${table} set ${column} = $1 ${level === 'shop' ? '' : 'where id = $2'}`, level === 'shop' ? [data] : [data, id]);
  });
  if (answer.problem) return answer;
  revalidatePath('/', 'layout');
  return saved([], warnings);
}

export async function applyNow(): Promise<Answer> {
  let count = 0;
  const answer = await act(async t => { count = await orders.applyToWaiting(t); });
  return answer.problem ? answer : { done: `Applied to ${count} waiting ${count === 1 ? 'design' : 'designs'}. No deadline was moved earlier.` };
}

export async function saveProduct(_: Answer, form: FormData): Promise<Answer> {
  const id = field(form, 'id'), name = field(form, 'name', 100).trim(), studio = field(form, 'studio');
  if (!name) return { problem: 'Enter a name.' };
  if (studio !== 'upload' && !STUDIOS.some(s => s.slug === studio)) return { problem: 'Choose a design page.' };
  const listings = field(form, 'listings').split(/[\s,]+/).filter(Boolean);
  if (listings.some(l => !/^\d{1,18}$/.test(l))) return { problem: 'Etsy listing numbers contain only digits.' };
  const studioOptions = STUDIOS.find(s => s.slug === studio)?.options ?? [];
  const options: Record<string, string> = {};
  for (const o of studioOptions) {
    const value = field(form, `option:${o.key}`, 200).trim();
    if (value) options[o.key] = value;
  }
  const values = [name, studio, JSON.stringify(options), listings, form.get('hidden') === 'on'];
  await requireOwner();
  if (id) await db().query('update products set name = $1, studio = $2, options = $3, etsy_listing_ids = $4, hidden = $5 where id = $6', [...values, id]);
  else await db().query('insert into products (name, studio, options, etsy_listing_ids, hidden, position) select $1, $2, $3, $4, $5, coalesce(max(position), 0) + 1 from products', values);
  revalidatePath('/admin', 'layout');
  return { done: 'Saved.' };
}

export async function removeProduct(_: Answer, form: FormData): Promise<Answer> {
  await requireOwner();
  await db().query('delete from products where id = $1', [field(form, 'id')]);
  redirect('/admin/products');
}
