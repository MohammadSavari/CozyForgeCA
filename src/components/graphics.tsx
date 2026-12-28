import type { ReactNode } from 'react';

// Small drawings. The content policy forbids inline styles, so sizes and colours are attributes.

const Line = ({ children, size = 40 }: { children: ReactNode; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);

const STUDIO_ICONS: Record<string, ReactNode> = {
  map: <><path d="M20 34s-9-9.500-9-16.500a9 9 0 0 1 18 0C29 24.500 20 34 20 34Z" /><circle cx="20" cy="17" r="3" /><path d="M4 24l5 2M31 26l5-3M5 35h30" /></>,
  sky: <><circle cx="20" cy="20" r="16" /><path d="M10 22l7-6 6 5 7-8" /><g fill="currentColor"><circle cx="10" cy="22" r="1.500" /><circle cx="17" cy="16" r="1.500" /><circle cx="23" cy="21" r="1.500" /><circle cx="30" cy="13" r="1.500" /></g><path d="M15 29h.1M26 28h.1" /></>,
  'name-lamp': <><path d="M10 29a6.500 6.500 0 0 1 0-13 10 10 0 0 1 19-2 7.500 7.500 0 0 1 1 15Z" /><path d="M15 29v5h10v-5M15 22h10" /></>,
  upload: <><path d="M20 26V8M13 15l7-7 7 7" /><path d="M7 24v8h26v-8" /></>,
};
const ICONS = {
  look: <><path d="M4 20s6-10 16-10 16 10 16 10-6 10-16 10S4 20 4 20Z" /><circle cx="20" cy="20" r="5" /></>,
  answer: <><path d="M6 8h28v19H18l-7 6v-6H6Z" /><path d="M14 17.500l4 4 8-8" /></>,
  laser: <><path d="M14 5h12v7l-4 5h-4l-4-5ZM20 17v12M6 34h28M11 24l3 3M29 24l-3 3" /></>,
  heart: <path d="M20 33S6 25 6 15.500a7.500 7.500 0 0 1 14-3.700 7.500 7.500 0 0 1 14 3.700C34 25 20 33 20 33Z" />,
  pencil: <path d="M8 32l2-8L27 7l6 6-17 17ZM23 11l6 6" />,
  size: <><path d="M6 14h28v12H6ZM12 14v5M18 14v7M24 14v5M30 14v7" /></>,
  text: <path d="M9 12V8h22v4M20 8v24M15 32h10" />,
  orders: <><path d="M7 13l13-7 13 7v14l-13 7-13-7Z" /><path d="M7 13l13 7 13-7M20 20v14" /></>,
  lamp: <><path d="M11 28V15a9 9 0 0 1 18 0v13M7 28h26v6H7Z" /><path d="M17 17l3 3 3-3" /></>,
  door: <><path d="M22 7h10v26H22" /><path d="M6 20h18M18 14l6 6-6 6" /></>,
  settings: <><path d="M6 12h14M28 12h6M6 28h6M20 28h14" /><circle cx="24" cy="12" r="4" /><circle cx="16" cy="28" r="4" /></>,
  clock: <><circle cx="20" cy="20" r="14" /><path d="M20 11v9l6 4" /></>,
  flag: <path d="M10 35V6h19l-4 7 4 7H10" />,
  check: <path d="M8 21l8 8 16-18" />,
  key: <><circle cx="13" cy="20" r="7" /><path d="M20 20h15v6M29 20v5" /></>,
  palette: <><path d="M20 5a15 15 0 1 0 0 30c4 0 2-5 4-7s11 1 11-8A15 15 0 0 0 20 5Z" /><path d="M13 17h.1M20 12h.1M27 17h.1" /></>,
  search: <><circle cx="17" cy="17" r="10" /><path d="M25 25l9 9" /></>,
} satisfies Record<string, ReactNode>;
export type IconName = keyof typeof ICONS;
export const Icon = ({ name, size = 24 }: { name: IconName; size?: number }) => <Line size={size}>{ICONS[name]}</Line>;
export const StudioIcon = ({ slug }: { slug: string }) => <Line>{(Object.hasOwn(STUDIO_ICONS, slug) && STUDIO_ICONS[slug]) || <path d="M9 31l3-9L28 6l6 6-16 16ZM25 9l6 6" />}</Line>;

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
