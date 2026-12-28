import type { Metadata } from 'next';
import { requireOwner } from '@/features/access/session';
import { type Changes, type Group, GROUPS } from '@/features/settings/field-types';
import { clean, resolve } from '@/features/settings/settings';
import { SettingsForm } from '@/features/settings/settings-form';
import { storedSettings } from '@/features/settings/shop';
import { ActionForm } from '@/ui/action-form';
import { FileForm } from '@/ui/file-form';
import { applyNow, saveSettings } from './actions';
import { EtsyCard } from './etsy-card';

export const metadata: Metadata = { title: 'Settings' };

export default async function SettingsPage({ searchParams }: PageProps<'/admin/settings'>) {
  await requireOwner();
  const stored = await storedSettings();
  const { etsy } = await searchParams;
  return (
    <>
      <h1>Settings</h1>
      <p>These apply to the whole shop. A <a href="/admin/products">lamp type</a> or a single order can have its own.
        Texts can contain {'{name}'}, {'{deadline}'} and others: keep the braces, and the real value appears there.</p>
      <SettingsForm action={saveSettings} level="shop" own={clean(stored) as Changes} defaults={resolve({})} sources={{}} groups={Object.keys(GROUPS) as Group[]} />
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
