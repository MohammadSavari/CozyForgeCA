/* eslint-disable @next/next/no-img-element -- already small, and in the shop's light: see app/examples/[picture] */
import 'server-only';
import { StudioIcon } from './pictures';
import { shopExamples } from './shop-examples';

// What a design page makes, as a small picture: its first template. It only decorates the name beside it.
export async function StudioPicture({ slug }: { slug: string }) {
  const example = (await shopExamples()).find(e => e.studio === slug);
  return (
    <span className="stage studio-picture">
      {example ? <img src={`/examples/${example.slug}-small.webp`} alt="" width={example.width} height={example.height} loading="lazy" /> : <StudioIcon slug={slug} />}
    </span>
  );
}
