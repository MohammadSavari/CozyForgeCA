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
