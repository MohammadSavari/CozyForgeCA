'use client';

import { useEffect, useState } from 'react';

const show = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  const [d, h, m] = [Math.floor(s / 86400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60];
  return d ? `${d} d ${h} h ${m} min` : h ? `${h} h ${m} min` : `${m} min ${s % 60} s`;
};

// Counts from the server's idea of the time left, because this device's clock may be wrong.
export function Countdown({ ms }: { ms: number }) {
  const [now, setNow] = useState(ms);
  useEffect(() => {
    const end = Date.now() + ms;
    const timer = setInterval(() => {
      const rest = end - Date.now();
      setNow(rest);
      if (rest <= 0) {
        clearInterval(timer);
        window.location.reload(); // the page now says what happened
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [ms]);
  return <strong role="timer">{show(now)}</strong>;
}
