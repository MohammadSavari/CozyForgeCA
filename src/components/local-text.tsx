'use client';

import { useSyncExternalStore } from 'react';

const never = () => () => {};

// Fills moments such as {deadline} into a text, in the reader's own time zone.
// The server writes the shop's time first, for the moment before the page is ready.
export function LocalText({ text, times, zone, className }: { text: string; times: Record<string, string | null>; zone: string; className?: string }) {
  const here = useSyncExternalStore(never, () => Intl.DateTimeFormat().resolvedOptions().timeZone, () => zone);
  const shown = text.replace(/\{(\w+)\}/g, (all, key: string) => {
    const iso = Object.hasOwn(times, key) ? times[key] : null;
    return iso ? new Intl.DateTimeFormat('en-CA', {
      timeZone: here, weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
    }).format(new Date(iso)) : all;
  });
  return <span className={className}>{shown}</span>;
}
