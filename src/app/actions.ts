'use server';

import { redirect } from 'next/navigation';
import { transaction } from '@/core/db';
import { authSecret } from '@/core/env';
import type { Answer } from '@/core/form';
import { signIn } from '@/features/access/accounts';
import { CUSTOMER_COOKIE } from '@/features/access/cookies';
import { networkAddress, startSession } from '@/features/access/session';
import { currentDesign, readDesigns } from '@/features/orders/designs';
import { codeWorks } from '@/features/orders/rules';
import { shop } from '@/features/settings/shop';

export async function enter(_: Answer, form: FormData): Promise<Answer> {
  const s = await shop();
  const address = await networkAddress();
  const result = await transaction(t => signIn(t, authSecret(), String(form.get('code') ?? '').slice(0, 100), address, s.sessionDays,
    async id => codeWorks(currentDesign(await readDesigns(t, id))?.review ?? null, new Date())));
  if ('problem' in result) return { problem: result.problem === 'limit' ? 'Too many wrong codes. Please try again in an hour.' : s.wrongCode };
  await startSession(CUSTOMER_COOKIE, result.token, s.sessionDays);
  redirect('/design');
}
