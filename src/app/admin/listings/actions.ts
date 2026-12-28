'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { deleteFolder } from '@/core/files';
import { field, type Answer } from '@/core/form';
import { deleteListing, showListing } from '@/features/listings/listings';
import { act } from '../act';

export async function switchListing(_: Answer, form: FormData): Promise<Answer> {
  const answer = await act(async t => { await showListing(t, field(form, 'id'), field(form, 'to') === 'on'); });
  revalidatePath('/shop', 'layout');
  return answer;
}

export async function removeListing(_: Answer, form: FormData): Promise<Answer> {
  const id = field(form, 'id');
  if (!/^\d{1,18}$/.test(id)) return { problem: 'This listing no longer exists.' };
  const answer = await act(async t => { await deleteListing(t, id); });
  if (answer.problem) return answer;
  await deleteFolder(`designs/listing-${id}/`);
  redirect('/admin/listings');
}
