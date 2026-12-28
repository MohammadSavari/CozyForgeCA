import type { Changes } from '../settings/field-types.ts';
import type { Review, Who } from './rules.ts';

export interface Order {
  id: string;
  productId: string | null;
  productName: string | null;
  source: 'manual' | 'etsy' | 'shop';
  receiptId: string | null;
  quantity: number;
  customerName: string;
  item: string;
  personalization: string;
  note: string;
  contact: string; // of an order from the shop page
  settings: Changes;
  step: string | null;
  createdAt: Date;
}

export interface Design {
  id: string;
  studio: string;
  state: unknown;
  widthMm: number | null;
  heightMm: number | null;
  texts: string[];
  message: string;
  previewKey: string;
  svgKey: string | null;
  pdfKey: string | null;
  createdAt: Date;
  number: number | null; // the version the customer sees; null = not sent
  review: Review | null;
}

export interface Comment {
  id: string;
  number: number | null;
  author: 'customer' | 'owner';
  kind: 'comment' | 'change';
  body: string;
  createdAt: Date;
  readAt: Date | null;
}

export interface OrderEvent {
  kind: string;
  who: Who;
  detail: string;
  number: number | null;
  at: Date;
}

// What the customer asked to change in the version they see, unless it was approved since.
export function changeAsked(design: Design | null, comments: Comment[]): string | null {
  if (!design || design.review?.decision === 'approved') return null;
  return comments.filter(c => c.kind === 'change' && c.number === design.number).at(-1)?.body ?? null;
}

export type State = 'design' | 'waiting' | 'changes' | 'expired' | 'approved';
export const stateOf = (v: Review | null): State => (!v ? 'design' : v.decision ?? 'waiting');
