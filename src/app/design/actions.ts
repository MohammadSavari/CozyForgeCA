'use server';

import { revalidatePath } from 'next/cache';
import type { Answer } from '@/components/action-form';
import type { Database } from '../../../db/migrations.mts';
import { transaction } from '@/lib/db';
import * as orders from '@/lib/orders';
import { requireCustomer } from '@/lib/session';

const field = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === 'string' ? value : '';
};

// The order always comes from the session. The form only says which version was on the screen.
async function act(form: FormData, task: (t: Database, orderId: string, designId: string) => Promise<void>): Promise<Answer> {
  const orderId = await requireCustomer();
  try {
    await transaction(t => task(t, orderId, field(form, 'design')));
  } catch (error) {
    if (!(error instanceof orders.Refused)) throw error;
    revalidatePath('/design');
    return { problem: error.message };
  }
  revalidatePath('/design');
  return {};
}

export async function approve(_: Answer, form: FormData) {
  return act(form, (t, o, d) => orders.customerApproves(t, o, d, form.getAll('tick').length));
}
export async function write(_: Answer, form: FormData) {
  return act(form, (t, o, d) => (field(form, 'kind') === 'change' ? orders.customerAsksChange : orders.customerComments)(t, o, d, field(form, 'body')));
}
export async function extend(_: Answer, form: FormData) {
  return act(form, (t, o, d) => orders.customerExtends(t, o, d));
}
export async function undo(_: Answer, form: FormData) {
  return act(form, (t, o, d) => orders.customerUndoes(t, o, d));
}
