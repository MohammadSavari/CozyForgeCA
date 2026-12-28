/* eslint-disable @next/next/no-img-element -- already small, and the same for everyone */
import type { Example } from '@/lib/examples';

export const ExamplePicture = ({ example, small }: { example: Example; small?: boolean }) => (
  <img src={`/examples/${example.slug}${small ? '-small' : ''}.webp`} alt={example.title} width={example.width} height={example.height} loading="lazy" />
);
