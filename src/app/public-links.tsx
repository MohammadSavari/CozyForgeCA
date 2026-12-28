import { isOpen, shop } from '@/features/settings/shop';
import { STUDIOS } from '@/features/studios/studios';
import { SiteMenu } from './site-menu';

// The design pages that visitors may try.
export async function openStudios() {
  const open = await Promise.all(STUDIOS.map(s => isOpen(s.slug)));
  return STUDIOS.filter((_, i) => open[i]);
}

// The menu of the site: the pages that are switched on.
export async function PublicLinks() {
  const s = await shop();
  const links = [
    s.showExamples && ['/examples', s.navExamples],
    await isOpen('shop') && ['/shop', s.navShop],
    (await openStudios()).length > 0 && ['/try', s.tryTitle],
  ].filter((l): l is [string, string] => Array.isArray(l));
  return links.length > 0 && <SiteMenu links={[...links, ['/', s.navDesign]]} label={s.shopName} />;
}
