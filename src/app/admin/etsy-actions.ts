'use server';

import { revalidatePath } from 'next/cache';
import type { Answer } from '@/components/action-form';
import { db, transaction } from '@/lib/db';
import { etsyApp, sync } from '@/lib/etsy';
import { authSecret, requireOwner } from '@/lib/session';

export async function syncNow(): Promise<Answer> {
  await requireOwner();
  const app = etsyApp();
  if (!app) return { problem: 'ETSY_API_KEY and ETSY_SHARED_SECRET are not set.' };
  try {
    const added = await sync(transaction, authSecret(), app);
    revalidatePath('/admin', 'layout');
    return { done: added ? `Added ${added} ${added === 1 ? 'order' : 'orders'}.` : 'No new orders.' };
  } catch (error) {
    revalidatePath('/admin', 'layout');
    return { problem: error instanceof Error ? error.message : 'The sync failed.' };
  }
}

export async function disconnect(): Promise<Answer> {
  await requireOwner();
  await db().query('delete from etsy_connection');
  revalidatePath('/admin', 'layout');
  return { done: 'Disconnected. The orders stay.' };
}
