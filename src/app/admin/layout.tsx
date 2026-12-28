import type { ReactNode } from 'react';
import { isOwner } from '@/features/access/session';
import { NavLinks } from '@/ui/nav-links';

export default async function AdminLayout({ children }: LayoutProps<'/admin'> & { children: ReactNode }) {
  if (!(await isOwner())) return children; // the sign-in page; every other page checks by itself
  return (
    <>
      <nav className="night shop-nav" aria-label="Shop">
        <NavLinks links={[['/admin', 'Orders', 'orders'], ['/admin/products', 'Lamp types', 'lamp'], ['/admin/listings', 'Listings', 'tag'], ['/admin/website', 'Website', 'switch'], ['/admin/templates', 'Templates', 'look'], ['/admin/logins', 'Sign-ins', 'door'], ['/admin/settings', 'Settings', 'settings']]} />
        <form action="/sign-out?who=owner" method="post"><button className="link" type="submit">Sign out</button></form>
      </nav>
      {children}
    </>
  );
}
