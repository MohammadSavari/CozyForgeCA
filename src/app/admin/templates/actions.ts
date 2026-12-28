'use server';

import { revalidatePath } from 'next/cache';
import type { Answer } from '@/core/form';
import { storeExamples } from '@/features/settings/store';
import { checkArranged } from '@/features/studios/arrange';
import { EXAMPLES } from '@/features/studios/examples';
import { act } from '../act';

const list = (form: FormData, name: string) => form.getAll(name).filter((v): v is string => typeof v === 'string');

export async function saveTemplates(_: Answer, form: FormData): Promise<Answer> {
  const answer = await act(t => storeExamples(t, checkArranged(EXAMPLES, list(form, 'order'), list(form, 'hidden'))));
  if (answer.problem) return answer;
  revalidatePath('/', 'layout');
  return { done: 'Saved.' };
}
