'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { db } from '@/core/db';
import { field, type Answer } from '@/core/form';
import { requireOwner } from '@/features/access/session';
import { deleteProduct, saveProduct as storeProduct } from '@/features/products/products';
import { STUDIOS } from '@/features/studios/studios';

export async function saveProduct(_: Answer, form: FormData): Promise<Answer> {
  const id = field(form, 'id'), name = field(form, 'name', 100).trim(), studio = field(form, 'studio');
  if (!name) return { problem: 'Enter a name.' };
  if (studio !== 'upload' && !STUDIOS.some(s => s.slug === studio)) return { problem: 'Choose a design page.' };
  const listings = field(form, 'listings').split(/[\s,]+/).filter(Boolean);
  if (listings.some(l => !/^\d{1,18}$/.test(l))) return { problem: 'Etsy listing numbers contain only digits.' };
  const studioOptions = STUDIOS.find(s => s.slug === studio)?.options ?? [];
  const options: Record<string, string> = {};
  for (const o of studioOptions) {
    const value = field(form, `option:${o.key}`, 200).trim();
    if (value) options[o.key] = value;
  }
  await requireOwner();
  await storeProduct(db(), id || null, { name, studio, options, listings, hidden: form.get('hidden') === 'on' });
  revalidatePath('/admin', 'layout');
  return { done: 'Saved.' };
}

export async function removeProduct(_: Answer, form: FormData): Promise<Answer> {
  await requireOwner();
  await deleteProduct(db(), field(form, 'id'));
  redirect('/admin/products');
}
