import type { Order } from '@/lib/orders';
import type { Product } from '@/lib/products';

export function OrderFields({ products, order }: { products: Product[]; order?: Order }) {
  return (
    <>
      <div className="two">
        <label>Customer’s name<input name="customerName" required maxLength={200} defaultValue={order?.customerName} autoComplete="off" /></label>
        <label>Lamp type
          <select name="product" defaultValue={order?.productId ?? ''}>
            <option value="">Not chosen</option>
            {products.filter(p => !p.hidden || p.id === order?.productId).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
      </div>
      <label>Personalization
        <span className="muted">Paste it from Etsy. Lines such as “Name: Emma” or “Place: Ottawa” fill in the design page.</span>
        <textarea name="personalization" maxLength={8000} defaultValue={order?.personalization} rows={5} />
      </label>
      <label>Item or order number<input name="item" maxLength={300} defaultValue={order?.item} autoComplete="off" /></label>
      <label>Private note<textarea name="note" maxLength={8000} defaultValue={order?.note} /></label>
    </>
  );
}
