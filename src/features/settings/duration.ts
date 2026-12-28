import { DAY } from './field-types.ts';

// Times are stored in minutes, and shown in the largest unit that fits.
export const UNITS = { days: DAY, hours: 60, minutes: 1 } as const;
export type Unit = keyof typeof UNITS;
export function split(minutes: number): { amount: number; unit: Unit } {
  const unit = (Object.keys(UNITS) as Unit[]).find(u => minutes % UNITS[u] === 0) ?? 'minutes';
  return { amount: minutes / UNITS[unit], unit };
}
export function durationText(minutes: number): string {
  const { amount, unit } = split(minutes);
  return `${amount} ${amount === 1 ? unit.slice(0, -1) : unit}`;
}
