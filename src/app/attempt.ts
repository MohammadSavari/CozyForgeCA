import 'server-only';
import { revalidatePath } from 'next/cache';
import { transaction, type Database } from '@/core/db';
import type { Answer } from '@/core/form';
import { Refused } from '@/core/refused';

// Runs a change in a transaction, and shows the pages anew. A refusal is an answer, not an error.
export async function attempt(show: () => void, task: (t: Database) => Promise<void>): Promise<Answer> {
  try {
    await transaction(task);
    return {};
  } catch (error) {
    if (error instanceof Refused) return { problem: error.message };
    throw error;
  } finally {
    show();
  }
}

export const showAgain = (path: string, type?: 'layout') => () => revalidatePath(path, type);
