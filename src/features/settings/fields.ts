import type { Field } from './field-types.ts';
import { approvalFields } from './fields/approval.ts';
import { customerPageFields } from './fields/customer-page.ts';
import { lookFields } from './fields/look.ts';
import { messageFields } from './fields/messages.ts';
import { orderListFields } from './fields/order-list.ts';
import { shopPageFields } from './fields/shop-page.ts';

// Every adjustable setting, defined once: its starting value, its limits and its label.
// The settings pages are built from this list, so a new entry in fields/ is all a new setting needs.
export const FIELDS = { ...approvalFields, ...lookFields, ...customerPageFields, ...messageFields, ...orderListFields, ...shopPageFields };

export type Key = keyof typeof FIELDS;
export type Settings = { [K in Key]: (typeof FIELDS)[K] extends { type: 'choice'; options: infer O } ? keyof O
  : (typeof FIELDS)[K]['start'] extends number ? number
  : (typeof FIELDS)[K]['start'] extends boolean ? boolean
  : (typeof FIELDS)[K]['start'] extends string ? string : string[] };
export const KEYS = Object.keys(FIELDS) as Key[];
export const fieldOf = (key: Key): Field => FIELDS[key];
