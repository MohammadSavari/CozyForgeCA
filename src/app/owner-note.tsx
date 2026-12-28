import Link from 'next/link';
import { isOwner } from '@/features/access/session';

// The owner can always open these pages, so they have to be told what visitors get.
export async function OwnerNote({ open }: { open: boolean }) {
  if (!(await isOwner())) return null;
  return (
    <p className="status owner-note">
      {open ? 'Visitors can use this page. ' : 'Only you can see this page, because you are signed in. Visitors get “Page not found”. '}
      <Link href="/admin/website">{open ? 'Switch it off' : 'Switch it on'}</Link>
    </p>
  );
}
