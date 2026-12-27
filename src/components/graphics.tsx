import type { ReactNode } from 'react';

// Small drawings. The content policy forbids inline styles, so sizes and colours are attributes.

const Line = ({ children }: { children: ReactNode }) => (
  <svg width="40" height="40" viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);

const STUDIO_ICONS: Record<string, ReactNode> = {
  map: <><path d="M20 34s-9-9.500-9-16.500a9 9 0 0 1 18 0C29 24.500 20 34 20 34Z" /><circle cx="20" cy="17" r="3" /><path d="M4 24l5 2M31 26l5-3M5 35h30" /></>,
  sky: <><circle cx="20" cy="20" r="16" /><path d="M10 22l7-6 6 5 7-8" /><g fill="currentColor"><circle cx="10" cy="22" r="1.500" /><circle cx="17" cy="16" r="1.500" /><circle cx="23" cy="21" r="1.500" /><circle cx="30" cy="13" r="1.500" /></g><path d="M15 29h.1M26 28h.1" /></>,
  'name-lamp': <><path d="M10 29a6.500 6.500 0 0 1 0-13 10 10 0 0 1 19-2 7.500 7.500 0 0 1 1 15Z" /><path d="M15 29v5h10v-5M15 22h10" /></>,
};
export const StudioIcon = ({ slug }: { slug: string }) => <Line>{STUDIO_ICONS[slug] ?? <path d="M9 31l3-9L28 6l6 6-16 16ZM25 9l6 6" />}</Line>;

// Where the order is. Everything before "now" is done.
export function Progress({ steps, now, done }: { steps: string[]; now: number; done?: boolean }) {
  return (
    <ol className="progress">
      {steps.map((name, i) => {
        const past = i < now || (done && i === now);
        return (
          <li key={i} className={past ? 'past' : undefined} aria-current={i === now ? 'step' : undefined}>
            <span className="dot" aria-hidden="true">{past ? '✓' : i + 1}</span><span>{name}</span>
          </li>
        );
      })}
    </ol>
  );
}

// How much of the time is left, as a bar.
export function TimeBar({ left, total }: { left: number; total: number }) {
  const part = Math.max(0, Math.min(1, total > 0 ? left / total : 0));
  return (
    <svg className={`time-bar${part < 0.2 ? ' low' : ''}`} viewBox="0 0 100 4" preserveAspectRatio="none" aria-hidden="true">
      <rect className="track" width="100" height="4" /><rect className="rest" width={(part * 100).toFixed(1)} height="4" />
    </svg>
  );
}
