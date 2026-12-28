import Link from 'next/link';
import { StudioPicture } from '@/features/studios/studio-picture';
import { STUDIOS } from '@/features/studios/studios';
import { Icon } from '@/ui/icons';
import { FileForm } from '@/ui/file-form';
import type { OrderView } from '../load';

// The design pages, and a form for a design made elsewhere.
export function MakeDesign({ view }: { view: OrderView }) {
  const { id, designs, studio, product, change, edit, current } = view;
  return (
    <section className="card" id="make">
      <h2>{change !== null ? 'Make the change' : `Make ${designs.length ? 'a new version' : 'the design'}`}</h2>
      {change !== null && <blockquote className="pre" dir="auto">{change}</blockquote>}
      {edit && (
        <>
          <p><Link className="button primary" href={edit.to}><Icon name="pencil" size={20} /> Edit version {edit.number}</Link></p>
          <p className="muted">It opens as you saved it. Saving makes a new version, and the customer sees version {edit.number} until you send the new one.</p>
          <h3>Or start again</h3>
        </>
      )}
      {change !== null && !edit && <p>Version {current?.number} was uploaded. Change it in the program you made it with, and upload it below.</p>}
      <div className="choices">
        {[...STUDIOS].sort((a, b) => Number(b === studio) - Number(a === studio)).map(x => (
          <Link key={x.slug} className={`tile${x === studio ? ' chosen' : ''}`} href={`/admin/orders/${id}/design/${x.slug}`}><StudioPicture slug={x.slug} />{x.title}</Link>
        ))}
      </div>
      <details open={(product?.studio === 'upload' && !designs.length) || (change !== null && !edit)}>
        <summary>Upload a design made elsewhere</summary>
        <FileForm to={`/api/orders/${id}/upload`} button="Save as a new version">
          <label>Picture for the customer (PNG, JPG or WebP)<input type="file" name="preview" accept="image/png,image/jpeg,image/webp" required /></label>
          <p className="muted">It is shown on a dark background, so a transparent picture needs light lines.</p>
          <div className="two">
            <label>Laser PDF, if ready<input type="file" name="pdf" accept="application/pdf,.pdf" /></label>
            <label>SVG, if ready<input type="file" name="svg" accept="image/svg+xml,.svg" /></label>
            <label>Width (mm)<input type="number" name="width" min="1" max="2000" step="any" /></label>
            <label>Height (mm)<input type="number" name="height" min="1" max="2000" step="any" /></label>
          </div>
          <label>Texts on the lamp, one per line, for the customer to check<textarea name="texts" maxLength={4000} /></label>
          <label>Your words to the customer about this version<textarea name="message" maxLength={4000} /></label>
        </FileForm>
      </details>
    </section>
  );
}
