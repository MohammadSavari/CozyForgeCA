'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { keepOwnDesign, readOwnDesign } from '@/features/studios/own-design';
import { ActionForm } from '@/ui/action-form';
import { placeOrder } from '../actions';

export function OrderForm({ listing, studio, asks, optional, ask, styles, canTry, texts, disabled }: {
  listing: string; studio: string; asks: string[]; optional: string[]; ask: string; styles: string[]; canTry: boolean; texts: { button: string; payment: string; tryTitle: string }; disabled: boolean;
}) {
  const [own, setOwn] = useState<string | null>(null);
  useEffect(() => {
    const d = studio ? readOwnDesign(studio) : null;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- only the browser knows it, after the page is there
    if (d) setOwn(JSON.stringify(d.state));
  }, [studio]);
  return (
    <ActionForm action={placeOrder} disabled={disabled}>
      <input type="hidden" name="listing" value={listing} />
      {own !== null ? (
        <div className="status own-design">
          <input type="hidden" name="drawn" value={own} />
          <strong>Your own design is part of this order.</strong>
          <span className="row"><Link href={`/try/${studio}`}>Change it</Link><button className="link" type="button" onClick={() => { keepOwnDesign(null); setOwn(null); }}>Order without it</button></span>
        </div>
      ) : (
        <>
          {canTry && <p><Link className="button" href={`/try/${studio}`}>{texts.tryTitle}</Link></p>}
          {asks.map(a => (
            <label key={a}><span>{a}{optional.includes(a) && <span className="muted"> (optional)</span>}</span>
              <input name={`ask:${a}`} type={a === 'Date' ? 'date' : a === 'Time' ? 'time' : 'text'} max={a === 'Date' ? '3000-12-31' : undefined} maxLength={a === 'Date' || a === 'Time' ? undefined : 200} required={!optional.includes(a)} dir="auto" /></label>
          ))}
          {asks.length === 0 && <label>{ask || 'What should be on your lamp?'}<textarea name="words" required maxLength={2000} dir="auto" /></label>}
          {styles.length > 0 && <label>Style<select name="style" defaultValue=""><option value="">Choose for me</option>{styles.map(x => <option key={x}>{x}</option>)}</select></label>}
        </>
      )}
      <label><span>Anything else?<span className="muted"> (optional)</span></span><textarea name="more" maxLength={2000} rows={3} dir="auto" /></label>
      <div className="two">
        <label>Your name<input name="customer" required maxLength={200} autoComplete="name" /></label>
        <label>Your email<input name="email" type="email" required maxLength={200} autoComplete="email" /></label>
      </div>
      <label className="quantity">Quantity<input name="quantity" type="number" min="1" max="20" defaultValue="1" required /></label>
      <label className="visually-hidden" aria-hidden="true">Leave this empty<input name="website" tabIndex={-1} autoComplete="off" /></label>
      <p className="pre muted">{texts.payment}</p>
      <button className="button primary" type="submit">{texts.button}</button>
    </ActionForm>
  );
}
