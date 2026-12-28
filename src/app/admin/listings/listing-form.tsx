/* eslint-disable @next/next/no-img-element -- photos of the shop, already small */
import type { Listing } from '@/features/listings/listings';
import type { Product } from '@/features/products/products';
import { FileForm } from '@/ui/file-form';

const nameOf = (key: string) => key.split('/').pop()!;

export function ListingForm({ listing, products, currency }: { listing?: Listing; products: Product[]; currency: string }) {
  return (
    <FileForm to="/api/listings" button={listing ? 'Save' : 'Add the listing'}>
      <input type="hidden" name="id" value={listing?.id ?? ''} />
      <label>Title<input name="title" required maxLength={140} defaultValue={listing?.title} placeholder="Personalized map lamp of your place" /></label>
      <div className="two">
        <label>Price ({currency})<input name="price" required inputMode="decimal" maxLength={12} defaultValue={listing ? (listing.priceCents / 100).toFixed(2) : ''} /></label>
        <label>Lamp type
          <select name="product" defaultValue={listing?.productId ?? products[0]?.id ?? ''}>{products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
        </label>
      </div>
      <p className="muted">The order form asks what the design page of this lamp type needs, such as a place or a name.</p>
      <label>Description<textarea name="description" maxLength={8000} rows={7} defaultValue={listing?.description} /></label>
      <label>Highlights, one per line<textarea name="highlights" maxLength={2000} rows={4} defaultValue={listing?.highlights.join('\n')} placeholder={'3 mm clear acrylic\nLED stand included\nMade in Ottawa'} /></label>
      <label>What to ask the buyer<span className="muted">Only for a lamp type without a design page.</span><input name="ask" maxLength={300} defaultValue={listing?.ask} placeholder="The names and the date" /></label>
      {listing && listing.photos.length > 0 && (
        <fieldset className="plain">
          <strong>Photos</strong>
          <ul className="photo-list">
            {listing.photos.map((key, i) => (
              <li key={key}>
                <img src={`/shop/photos/${listing.id}/${nameOf(key)}`} alt={`Photo ${i + 1}`} loading="lazy" />
                <label className="tick"><input type="radio" name="cover" value={nameOf(key)} defaultChecked={i === 0} /> <span>Cover</span></label>
                <label className="tick"><input type="checkbox" name="remove" value={nameOf(key)} /> <span>Remove</span></label>
              </li>
            ))}
          </ul>
        </fieldset>
      )}
      <label>Add photos<span className="muted">PNG, JPG or WebP, up to 10 in all. Without photos, the page shows your example lamps.</span><input type="file" name="photos" multiple accept="image/png,image/jpeg,image/webp" /></label>
      <label className="tick"><input type="checkbox" name="active" defaultChecked={listing?.active} /> <span>Show it on the shop page</span></label>
    </FileForm>
  );
}
