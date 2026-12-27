import type { Metadata } from 'next';
import { ActionForm } from '@/components/action-form';
import { EtsyCard } from '@/components/etsy-card';
import { FileForm } from '@/components/file-form';
import { SettingsForm } from '@/components/settings-form';
import { db } from '@/lib/db';
import { shopSettings } from '@/lib/orders';
import { requireOwner } from '@/lib/session';
import { clean, GROUPS, resolve, type Changes, type Group } from '@/lib/settings';
import { applyNow } from '../actions';

export const metadata: Metadata = { title: 'Settings' };

export default async function SettingsPage({ searchParams }: PageProps<'/admin/settings'>) {
  await requireOwner();
  const stored = await shopSettings(db());
  const { etsy } = await searchParams;
  return (
    <>
      <h1>Settings</h1>
      <p>These apply to the whole shop. A <a href="/admin/products">lamp type</a> or a single order can have its own.
        Texts can contain {'{name}'}, {'{deadline}'} and others: keep the braces, and the real value appears there.</p>
      <SettingsForm level="shop" own={clean(stored) as Changes} defaults={resolve({})} sources={{}} groups={Object.keys(GROUPS) as Group[]} />
      <section className="card">
        <h2>Designs that are already waiting</h2>
        <p>They keep the rules they were sent with. You can give them today’s settings instead. A deadline may then move later, but never earlier.</p>
        <ActionForm action={applyNow}><button className="button" type="submit">Apply to waiting designs</button></ActionForm>
      </section>
      <section className="card">
        <h2>Logo</h2>
        <FileForm to="/api/logo" button="Save the logo">
          <label>PNG, JPG or WebP, up to 2 MB. Save without a file to remove it.<input type="file" name="logo" accept="image/png,image/jpeg,image/webp" /></label>
        </FileForm>
        {typeof stored._logo === 'string' && <p className="muted">A logo is in use.</p>}
      </section>
      <EtsyCard said={typeof etsy === 'string' ? etsy : ''} />
    </>
  );
}
