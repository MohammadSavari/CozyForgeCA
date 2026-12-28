'use server';

import { redirect } from 'next/navigation';
import { db, transaction } from '@/core/db';
import { authSecret, setting } from '@/core/env';
import { field, type Answer } from '@/core/form';
import { endOwnerSessions, signInAsOwner } from '@/features/access/accounts';
import { OWNER_COOKIE } from '@/features/access/cookies';
import { networkAddress, requireOwner, startSession } from '@/features/access/session';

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
  await endOwnerSessions(db());
  redirect('/admin/sign-in');
}
