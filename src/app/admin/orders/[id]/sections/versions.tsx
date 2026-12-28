/* eslint-disable @next/next/no-img-element -- private pictures, which the image optimizer must not keep */
import Link from 'next/link';
import { sizeText, when } from '@/features/orders/wording';
import type { OrderView } from '../load';

// Every design made for this order, sent or not.
export function Versions({ view }: { view: OrderView }) {
  const { id, s, designs, draft } = view;
  if (!designs.length) return null;
  return (
    <section className="card" id="versions">
      <h2>All versions</h2>
      <ul className="versions">
        {designs.map(d => (
          <li key={d.id}>
            <div className="stage"><a href={`/files/${d.id}/preview`} target="_blank" rel="noopener"><img src={`/files/${d.id}/preview`} alt={d.number ? `Version ${d.number}` : 'Not sent'} /></a></div>
            <p><strong>{d.number ? `Version ${d.number}` : d === draft ? 'Not sent yet' : 'Never sent'}</strong></p>
            <p className="muted">{[sizeText(d.widthMm, d.heightMm), when(d.createdAt, s.zone)].filter(Boolean).join(' · ')}</p>
            {d.state !== null && <p><Link href={`/admin/orders/${id}/design/${d.studio}?from=${d.id}`}>Open and change</Link></p>}
            {(d.pdfKey || d.svgKey) && <p className="muted">{d.pdfKey && <a href={`/files/${d.id}/pdf`}>PDF</a>} {d.svgKey && <a href={`/files/${d.id}/svg`}>SVG</a>}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}
