
import type { Order } from '@/features/orders/types';
import type { Product } from '@/features/products/products';
import { StudioPicture } from '@/features/studios/studio-picture';
import { IdeaBox } from '@/ui/idea-box';

export function OrderFields({ products, order }: { products: Product[]; order?: Order }) {
  return (
    <>
        <label>Customer’s name<input name="customerName" required maxLength={200} defaultValue={order?.customerName} autoComplete="off" /></label>
      <div role="radiogroup" aria-label="Lamp type" className="ideas-box">
        <strong>Lamp type</strong>
        <div className="choices">
          {products.filter(p => !p.hidden || p.id === order?.productId).map(p => (
            <label key={p.id} className="tile pick"><input type="radio" name="product" value={p.id} defaultChecked={p.id === order?.productId} /><StudioPicture slug={p.studio} />{p.name}</label>
          ))}
        </div>
        <label className="tick"><input type="radio" name="product" value="" defaultChecked={!order?.productId} /> <span>Choose later</span></label>
      </div>
      <IdeaBox name="personalization" label="Personalization" maxLength={8000} value={order?.personalization} rows={5} ideas={['Style', 'Name', 'Message', 'Second line', 'Place', 'Date', 'Time', 'Font']}
        hint="Paste it from Etsy. Lines such as “Name: Emma” or “Place: Ottawa” fill in the design page. Tap to add one." />
      <label>Item or order number<input name="item" maxLength={300} defaultValue={order?.item} autoComplete="off" /></label>
      <label>Private note<textarea name="note" maxLength={8000} defaultValue={order?.note} /></label>
    </>
  );
}
