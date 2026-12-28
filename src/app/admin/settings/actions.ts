'use server';

import { revalidatePath } from 'next/cache';
import { field, type Answer } from '@/core/form';
import { applyToWaiting } from '@/features/orders/owner';
import { GROUPS, type Group } from '@/features/settings/field-types';
import { readForm } from '@/features/settings/form';
import { storeSettings } from '@/features/settings/store';
import { act } from '../act';

// Each settings page holds some groups. The others stay as they are.
export async function saveSettings(_: Answer, form: FormData): Promise<Answer> {
  const level = field(form, 'level');
  const groups = form.getAll('group').filter((g): g is Group => typeof g === 'string' && Object.hasOwn(GROUPS, g));
  if (level !== 'shop' && level !== 'product' && level !== 'order') return { problem: 'Unknown settings.' };
  const { changes, problems, warnings } = readForm(form, level, groups);
  if (problems.length) return { problem: `Not saved. ${problems.join(' ')}` };
  const answer = await act(t => storeSettings(t, level, field(form, 'id'), groups, changes));
  if (answer.problem) return answer;
  revalidatePath('/', 'layout');
  return { done: ['Saved.', ...warnings.map(w => `Careful: ${w}`)].join(' ') };
}

export async function applyNow(): Promise<Answer> {
  let count = 0;
  const answer = await act(async t => { count = await applyToWaiting(t); });
  return answer.problem ? answer : { done: `Applied to ${count} waiting ${count === 1 ? 'design' : 'designs'}. No deadline was moved earlier.` };
}
