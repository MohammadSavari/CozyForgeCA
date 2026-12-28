'use server';

import { revalidatePath } from 'next/cache';
import type { Answer } from '@/core/form';
import { storeOpen } from '@/features/settings/store';
import { STUDIOS } from '@/features/studios/studios';
import { act } from '../act';

export async function saveOpen(_: Answer, form: FormData): Promise<Answer> {
  const known = ['shop', ...STUDIOS.map(s => s.slug)].filter(x => form.get(`open:${x}`) === 'on');
  const answer = await act(t => storeOpen(t, known));
  if (answer.problem) return answer;
  revalidatePath('/', 'layout');
  return { done: known.length ? 'Saved. The website shows it now.' : 'Saved. Everything on this page is off.' };
}
