import type { ListedOrder, State } from '@/lib/orders';
import { nameAndColor, type Settings } from '@/lib/settings';

export const stateName = (s: Settings, state: State) =>
  nameAndColor(line(s, state)).name;

const line = (s: Settings, state: State) => ({ design: s.nameDesign, waiting: s.nameWaiting, changes: s.nameChanges, expired: s.nameExpired, approved: s.nameApproved }[state]);
export const Dot = ({ s, state }: { s: Settings; state: State }) => (
  <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><circle cx="5" cy="5" r="5" fill={nameAndColor(line(s, state)).color} /></svg>
);

// The content policy forbids inline styles, so the colour is drawn as a small dot.
export function Badge({ line }: { line: string }) {
  const { name, color } = nameAndColor(line);
  return (
    <span className="badge">
      <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><circle cx="5" cy="5" r="5" fill={color} /></svg> {name}
    </span>
  );
}

export function StateBadge({ s, state, step }: { s: Settings; state: State; step?: ListedOrder['step'] }) {
  if (state === 'approved' && step) return <Badge line={s.steps.find(l => nameAndColor(l).name === step) ?? step} />;
  return <Badge line={line(s, state)} />;
}
