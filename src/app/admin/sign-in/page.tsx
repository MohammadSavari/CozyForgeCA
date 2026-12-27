import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { ActionForm } from '@/components/action-form';
import { LaserScene } from '@/components/laser';
import { isOwner } from '@/lib/session';
import { signInOwner } from '../actions';

export const metadata: Metadata = { title: 'Shop sign-in' };

export default async function OwnerSignIn() {
  if (await isOwner()) redirect('/admin');
  return (
    <section className="night welcome">
      <LaserScene />
      <div className="stack">
      <h1>Shop sign-in</h1>
      <ActionForm action={signInOwner}>
        <label>Admin code<input type="password" name="code" autoComplete="current-password" required maxLength={300} /></label>
        <button className="button primary" type="submit">Sign in</button>
      </ActionForm>
      </div>
    </section>
  );
}
