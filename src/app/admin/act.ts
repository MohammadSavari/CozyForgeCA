import 'server-only';
import type { Database } from '@/core/db';
import type { Answer } from '@/core/form';
import { requireOwner } from '@/features/access/session';
import { attempt, showAgain } from '../attempt';

// Every change the owner makes goes through here.
export async function act(task: (t: Database) => Promise<void>): Promise<Answer> {
  await requireOwner();
  return attempt(showAgain('/admin', 'layout'), task);
}
