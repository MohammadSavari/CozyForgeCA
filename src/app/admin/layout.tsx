import Link from 'next/link';
import type { ReactNode } from 'react';
import { isOwner } from '@/lib/session';

export default async function AdminLayout({ children }: LayoutProps<'/admin'> & { children: ReactNode }) {
  if (!(await isOwner())) return children; // the sign-in page; every other page checks by itself
  return (
    <>
      <nav className="row between" aria-label="Shop">
        <div className="filters">
          <Link className="button" href="/admin">Orders</Link>
          <Link className="button" href="/admin/products">Lamp types</Link>
          <Link className="button" href="/admin/settings">Settings</Link>
        </div>
        <form action="/sign-out?who=owner" method="post"><button className="link" type="submit">Sign out</button></form>
      </nav>
      {children}
    </>
  );
}
