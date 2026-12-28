import type { Metadata } from 'next';
import Link from 'next/link';
import { db } from '@/core/db';
import { readLogins } from '@/features/access/logins';
import { requireOwner } from '@/features/access/session';
import { whenExactly } from '@/features/orders/wording';
import { shop } from '@/features/settings/shop';
import { ActionForm } from '@/ui/action-form';
import { signOutEverywhere } from '../sign-in/actions';

const zoneName = (zone: string) => new Intl.DateTimeFormat('en-CA', { timeZone: zone, timeZoneName: 'longGeneric' })
  .formatToParts(new Date()).find(p => p.type === 'timeZoneName')?.value ?? zone;

export const metadata: Metadata = { title: 'Sign-ins' };

export default async function LoginsPage() {
  await requireOwner();
  const { zone } = await shop();
  const logins = await readLogins(db(), 300);
  return (
    <>
      <h1>Sign-ins</h1>
      <p>When customers and you came to the site, newest first. Times are in {zoneName(zone)}. The list keeps one year and shows the last 300.</p>
      {logins.length === 0 ? <p className="card">Nobody has signed in since this list was added.</p> : (
        <div className="card table">
          <table>
            <thead><tr><th scope="col">Who</th><th scope="col">What</th><th scope="col">Date and time</th></tr></thead>
            <tbody>
              {logins.map((l, i) => (
                <tr key={i}>
                  <td>{l.orderId ? <Link href={`/admin/orders/${l.orderId}`} prefetch={false}>{l.name}</Link> : <strong>You (shop)</strong>}</td>
                  <td>{l.kind === 'visit' ? 'Came back' : 'Signed in'}</td>
                  <td><time dateTime={l.at.toISOString()}>{whenExactly(l.at, zone)}</time></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <section className="card">
        <h2>Is there a shop sign-in that was not you?</h2>
        <p>Sign out every device, then change <strong>ADMIN_CODE</strong> on Railway. Customer codes keep working.</p>
        <ActionForm action={signOutEverywhere}><button className="button danger" type="submit">Sign out all shop devices</button></ActionForm>
      </section>
    </>
  );
}
