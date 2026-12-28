'use client';

import { useState } from 'react';
import type { Product } from '@/features/products/products';
import type { Studio } from '@/features/studios/studios';
import { ActionForm } from '@/ui/action-form';
import { saveProduct } from './actions';

export function ProductForm({ product, studios }: { product?: Product; studios: Studio[] }) {
  const [slug, setSlug] = useState(product?.studio ?? 'upload');
  const options = studios.find(s => s.slug === slug)?.options ?? [];
  return (
    <ActionForm action={saveProduct} clear={!product}>
      <input type="hidden" name="id" value={product?.id ?? ''} />
      <div className="two">
        <label>Name<input name="name" required maxLength={100} defaultValue={product?.name} /></label>
        <label>Design page
          <select name="studio" value={slug} onChange={e => setSlug(e.target.value)}>
            {studios.map(s => <option key={s.slug} value={s.slug}>{s.title}</option>)}
            <option value="upload">None: upload the design</option>
          </select>
        </label>
      </div>
      {options.length > 0 && (
        <>
          <h3>Starting options</h3>
          <p className="muted">Leave empty to use the design page’s own.</p>
          <div className="two">
            {options.map(o => (
              <label key={`${slug}:${o.key}`}>{o.label}<input name={`option:${o.key}`} maxLength={200} defaultValue={product?.options[o.key]} placeholder={o.hint} /></label>
            ))}
          </div>
        </>
      )}
      <label>Etsy listing numbers<span className="muted">Orders for these listings get this lamp type.</span><input name="listings" defaultValue={product?.listings.join(', ')} inputMode="numeric" /></label>
      <label className="tick"><input type="checkbox" name="hidden" defaultChecked={product?.hidden} /> <span>Hide it from new orders</span></label>
      <button className="button primary" type="submit">{product ? 'Save' : 'Add'}</button>
    </ActionForm>
  );
}
