// What a setting can be, and short ways to write one. The settings themselves are in fields/.

export type Value = string | number | boolean | string[];
export type Changes = Record<string, Value>;

interface Base<T extends Value> {
  group: Group;
  label: string;
  hint?: string;
  start: T;
  shopOnly?: boolean; // the same for every product and order
}
export type Field =
  | (Base<number> & { type: 'duration'; min: number; max: number }) // in minutes
  | (Base<number> & { type: 'number'; min: number; max: number })
  | (Base<string> & { type: 'choice'; options: Record<string, string> })
  | (Base<boolean> & { type: 'switch' })
  | (Base<string> & { type: 'text' | 'long'; max: number; needs?: string[]; optional?: boolean })
  | (Base<string> & { type: 'color' | 'time' | 'zone' })
  | (Base<string[]> & { type: 'lines'; max: number });

export const GROUPS = {
  approval: 'Approval, and comments after it',
  time: 'Time limit',
  end: 'When the time runs out',
  comments: 'Comments and changes',
  customer: 'What the customer may do',
  access: 'Access',
  light: 'Light of the lamp',
  look: 'Look',
  page: 'Texts on the customer page',
  states: 'Texts for each state',
  message: 'Message to copy',
  list: 'Order list',
  shop: 'Shop page, and trying designs',
} as const;
export type Group = keyof typeof GROUPS;

export const DAY = 24 * 60;
const YEAR = 365 * DAY;
export const duration = (group: Group, label: string, start: number, hint?: string) =>
  ({ type: 'duration', group, label, start, hint, min: 1, max: YEAR }) as const;
export const choice = <K extends string>(group: Group, label: string, options: Record<K, string>, start: NoInfer<K>, hint?: string) =>
  ({ type: 'choice', group, label, options, start: start as K, hint }) as const;
export const onOff = (group: Group, label: string, start: boolean, hint?: string) =>
  ({ type: 'switch', group, label, start, hint }) as const;
export const words = (group: Group, label: string, start: string, hint?: string) =>
  ({ type: 'text', group, label, start, hint, max: 300 }) as const;
export const long = (group: Group, label: string, start: string, hint?: string, needs?: string[]) =>
  ({ type: 'long', group, label, start, hint, max: 4000, needs }) as const;
export const color = (label: string, start: string, hint?: string) =>
  ({ type: 'color', group: 'look', label, start, hint, shopOnly: true }) as const;
