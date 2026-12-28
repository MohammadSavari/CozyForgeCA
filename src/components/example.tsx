/* eslint-disable @next/next/no-img-element -- already small, and the same for everyone */
import { EXAMPLES, type Example } from '@/lib/examples';
import { StudioIcon } from './graphics';

export const ExamplePicture = ({ example, small }: { example: Example; small?: boolean }) => (
  <img src={`/examples/${example.slug}${small ? '-small' : ''}.webp`} alt={example.title} width={example.width} height={example.height} loading="lazy" />
);

// What a design page makes, as a small picture. It only decorates the name beside it.
export function StudioPicture({ slug }: { slug: string }) {
  const example = EXAMPLES.find(e => e.studio === slug);
  return (
    <span className="stage studio-picture">
      {example ? <img src={`/examples/${example.slug}-small.webp`} alt="" width={example.width} height={example.height} loading="lazy" /> : <StudioIcon slug={slug} />}
    </span>
  );
}
