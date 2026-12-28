// Limits for what strangers may start. Kept in memory: the site runs as one server, and a restart only forgives.

// At most "own" times for each visitor and "all" times together within "ms". Answers whether this one may go on.
export function limiter(own: number, all: number, ms: number) {
  let hits: { who: string; at: number }[] = [];
  return (who: string, now = Date.now()): boolean => {
    hits = hits.filter(h => h.at > now - ms);
    if (hits.length >= all || hits.filter(h => h.who === who).length >= own) return false;
    hits.push({ who, at: now });
    return true;
  };
}

// Runs at most "together" tasks at once and lets "waiting" others wait. Null: too busy.
export function queue(together: number, waiting: number) {
  let running = 0;
  const line: (() => void)[] = [];
  return async <T>(task: () => Promise<T>): Promise<T | null> => {
    if (running >= together) {
      if (line.length >= waiting) return null;
      await new Promise<void>(go => line.push(go)); // the one who leaves hands over the place
    } else running++;
    try {
      return await task();
    } finally {
      const next = line.shift();
      if (next) next();
      else running--;
    }
  };
}
