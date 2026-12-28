'use server';

import type { Database } from '@/core/db';
import { field, type Answer } from '@/core/form';
import { requireCustomer } from '@/features/access/session';
import * as customer from '@/features/orders/customer';
import { attempt, showAgain } from '../attempt';

// The order always comes from the session. The form only says which version was on the screen.
async function act(form: FormData, task: (t: Database, orderId: string, designId: string) => Promise<void>): Promise<Answer> {
  const orderId = await requireCustomer();
  return attempt(showAgain('/design'), t => task(t, orderId, field(form, 'design')));
}

export async function approve(_: Answer, form: FormData) {
  return act(form, (t, o, d) => customer.customerApproves(t, o, d, form.getAll('tick').length));
}
export async function write(_: Answer, form: FormData) {
  return act(form, (t, o, d) => (field(form, 'kind') === 'change' ? customer.customerAsksChange : customer.customerComments)(t, o, d, field(form, 'body')));
}
export async function extend(_: Answer, form: FormData) {
  return act(form, (t, o, d) => customer.customerExtends(t, o, d));
}
export async function undo(_: Answer, form: FormData) {
  return act(form, (t, o, d) => customer.customerUndoes(t, o, d));
}
