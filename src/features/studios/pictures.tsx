/* eslint-disable @next/next/no-img-element -- already small, and in the shop's light: see app/examples/[picture] */
import type { ReactNode } from 'react';
import { Drawing } from '@/ui/icons';
import { EXAMPLES, type Example } from './examples';

// Without an icon here, a design page gets a pencil.
const STUDIO_ICONS: Record<string, ReactNode> = {
  map: <><path d="M20 34s-9-9.500-9-16.500a9 9 0 0 1 18 0C29 24.500 20 34 20 34Z" /><circle cx="20" cy="17" r="3" /><path d="M4 24l5 2M31 26l5-3M5 35h30" /></>,
  sky: <><circle cx="20" cy="20" r="16" /><path d="M10 22l7-6 6 5 7-8" /><g fill="currentColor"><circle cx="10" cy="22" r="1.500" /><circle cx="17" cy="16" r="1.500" /><circle cx="23" cy="21" r="1.500" /><circle cx="30" cy="13" r="1.500" /></g><path d="M15 29h.1M26 28h.1" /></>,
  'name-lamp': <><path d="M10 29a6.500 6.500 0 0 1 0-13 10 10 0 0 1 19-2 7.500 7.500 0 0 1 1 15Z" /><path d="M15 29v5h10v-5M15 22h10" /></>,
  upload: <><path d="M20 26V8M13 15l7-7 7 7" /><path d="M7 24v8h26v-8" /></>,
};
export const StudioIcon = ({ slug }: { slug: string }) => <Drawing>{(Object.hasOwn(STUDIO_ICONS, slug) && STUDIO_ICONS[slug]) || <path d="M9 31l3-9L28 6l6 6-16 16ZM25 9l6 6" />}</Drawing>;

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
