'use client';

import { useEffect, useState } from 'react';

const show = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  const [d, h, m] = [Math.floor(s / 86400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60];
  return d ? `${d} d ${h} h ${m} min` : h ? `${h} h ${m} min` : `${m} min ${s % 60} s`;
};

// Counts from the server's idea of the time left, because this device's clock may be wrong.
export function Countdown({ ms, total }: { ms: number; total: number }) {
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
  const part = Math.max(0, Math.min(1, now / Math.max(total, 1)));
  return (
    <p className="countdown">
      <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true">
        <circle className="track" cx="32" cy="32" r="27" />
        <circle className="rest" cx="32" cy="32" r="27" pathLength="1" strokeDasharray={`${part.toFixed(4)} 1`} transform="rotate(-90 32 32)" />
      </svg>
      <strong role="timer">{show(now)}</strong>
    </p>
  );
}
