'use server';

import { redirect } from 'next/navigation';
import type { Answer } from '@/components/action-form';
import { signIn } from '@/lib/accounts';
import { CUSTOMER_COOKIE } from '@/lib/cookie';
import { transaction } from '@/lib/db';
import { currentDesign, readDesigns } from '@/lib/orders';
import { codeWorks } from '@/lib/rules';
import { authSecret, networkAddress, shop, startSession } from '@/lib/session';

export async function enter(_: Answer, form: FormData): Promise<Answer> {
  const s = await shop();
  const address = await networkAddress();
  const result = await transaction(t => signIn(t, authSecret(), String(form.get('code') ?? '').slice(0, 100), address, s.sessionDays,
    async id => codeWorks(currentDesign(await readDesigns(t, id))?.review ?? null, new Date())));
  if ('problem' in result) return { problem: result.problem === 'limit' ? 'Too many wrong codes. Please try again in an hour.' : s.wrongCode };
  await startSession(CUSTOMER_COOKIE, result.token, s.sessionDays);
  redirect('/design');
}
