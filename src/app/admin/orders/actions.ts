'use server';

import { redirect } from 'next/navigation';
import { authSecret } from '@/core/env';
import { deleteFolder } from '@/core/files';
import { field, type Answer } from '@/core/form';
import { Refused } from '@/core/refused';
import { requireOwner } from '@/features/access/session';
import * as manage from '@/features/orders/manage';
import type { OrderInput } from '@/features/orders/manage';
import * as owner from '@/features/orders/owner';
import type { OwnerAction } from '@/features/orders/owner';
import { readOrder } from '@/features/orders/read';
import { fromLocal } from '@/features/orders/rules';
import { UNITS, type Unit } from '@/features/settings/duration';
import { shop } from '@/features/settings/shop';
import { act } from '../act';

const orderInput = (form: FormData): OrderInput => ({
  productId: field(form, 'product') || null, customerName: field(form, 'customerName'), item: field(form, 'item'),
  personalization: field(form, 'personalization'), note: field(form, 'note'),
});

export async function addOrder(_: Answer, form: FormData): Promise<Answer> {
  let id: string | null = null;
  const answer = await act(async t => { id = await manage.createOrder(t, authSecret(), orderInput(form)); });
  if (id) redirect(`/admin/orders/${id}`);
  return answer;
}

export async function changeOrder(_: Answer, form: FormData): Promise<Answer> {
  const answer = await act(t => manage.updateOrder(t, field(form, 'order'), orderInput(form)));
  return answer.problem ? answer : { done: 'Saved.' };
}

export async function removeOrder(_: Answer, form: FormData): Promise<Answer> {
  const id = field(form, 'order');
  const answer = await act(async t => {
    if (!(await readOrder(t, id))) throw new Refused('This order no longer exists.');
    await manage.deleteOrder(t, id);
  });
  if (answer.problem) return answer;
  await deleteFolder(`designs/${id}/`);
  redirect('/admin');
}

export async function newCode(_: Answer, form: FormData): Promise<Answer> {
  const answer = await act(t => manage.replaceCode(t, authSecret(), field(form, 'order')));
  return answer.problem ? answer : { done: 'The old code no longer works. Send the customer the new message.' };
}

export async function send(_: Answer, form: FormData): Promise<Answer> {
  return act(t => owner.sendDesign(t, field(form, 'order'), field(form, 'design')));
}

export async function answer(_: Answer, form: FormData): Promise<Answer> {
  return act(t => owner.ownerComments(t, field(form, 'order'), field(form, 'body')));
}

export async function chooseStep(_: Answer, form: FormData): Promise<Answer> {
  return act(t => owner.setStep(t, field(form, 'order'), field(form, 'step') || null));
}

export async function control(_: Answer, form: FormData): Promise<Answer> {
  await requireOwner();
  const what = field(form, 'do');
  let action: OwnerAction;
  if (what === 'extend') {
    action = { do: 'extend', minutes: Math.round(Number(field(form, 'amount')) * (UNITS[field(form, 'unit') as Unit] ?? NaN)) };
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
  return act(t => owner.ownerActs(t, field(form, 'order'), action));
}
