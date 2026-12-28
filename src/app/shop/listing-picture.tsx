/* eslint-disable @next/next/no-img-element -- already small, and private while the listing is hidden */
import type { Listing } from '@/features/listings/listings';
import { ExamplePicture } from '@/features/studios/pictures';
import { shopExamples } from '@/features/studios/shop-examples';
import { Stand } from '@/ui/lamp';

// The photos of a listing. Without any, example lamps of its kind.
export async function listingPictures(l: Listing) {
  if (l.photos.length) return l.photos.map((key, i) => <img key={key} src={`/shop/photos/${l.id}/${key.split('/').pop()}`} alt={i ? `${l.title}, photo ${i + 1}` : l.title} />);
  return (await shopExamples()).filter(e => e.studio === l.studio).slice(0, 4).map(e => <span key={e.slug} className="lamp-body"><ExamplePicture example={e} /><Stand /></span>);
}
