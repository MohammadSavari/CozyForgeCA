import type { Database } from '../../core/db.ts';
import { resolve } from '../settings/settings.ts';
import type { Review, Who } from './rules.ts';
import type { Design } from './types.ts';

// The versions of an order's design.

const columns = (state: string) => `select id::text, order_id::text, studio, ${state} as state, width_mm, height_mm, texts, message, preview_key, svg_key, pdf_key, created_at,
  sent_number, sent_at, rules, limit_ms::float8, deadline, left_ms::float8, paused, opened_at, extended, decision, decided_at, decided_by from designs`;
export const DESIGN = columns('state');
// The settings of a design page can be large, so lists do without them.
export const DESIGN_IN_LIST = columns('null');

export function toDesign(r: Record<string, unknown>): Design {
  return {
    id: r.id as string, studio: r.studio as string, state: r.state, widthMm: r.width_mm as number | null, heightMm: r.height_mm as number | null,
    texts: r.texts as string[], message: r.message as string, previewKey: r.preview_key as string, svgKey: r.svg_key as string | null,
    pdfKey: r.pdf_key as string | null, createdAt: r.created_at as Date, number: r.sent_number as number | null,
    review: r.sent_at === null ? null : {
      sentAt: r.sent_at as Date, rules: resolve(r.rules), limitMs: r.limit_ms as number, deadline: r.deadline as Date | null,
      leftMs: r.left_ms as number | null, paused: r.paused as Review['paused'], openedAt: r.opened_at as Date | null, extended: r.extended as boolean,
      decision: r.decision as Review['decision'], decidedAt: r.decided_at as Date | null, decidedBy: r.decided_by as Who | null,
    },
  };
}

export async function readDesigns(db: Database, orderId: string): Promise<Design[]> {
  return (await db.query(`${DESIGN} where order_id = $1 order by id desc`, [orderId])).rows.map(toDesign);
}

// The newest version that was sent, which is the one the customer sees.
export const currentDesign = (designs: Design[]) => designs.filter(d => d.number !== null).sort((a, b) => b.number! - a.number!)[0] ?? null;

export interface DesignInput {
  studio: string;
  state: unknown;
  widthMm: number | null;
  heightMm: number | null;
  texts: string[];
  message: string;
  previewKey: string;
  svgKey: string | null;
  pdfKey: string | null;
}

export async function saveDesign(t: Database, orderId: string, d: DesignInput): Promise<string> {
  const { rows } = await t.query(
    `insert into designs (order_id, studio, state, width_mm, height_mm, texts, message, preview_key, svg_key, pdf_key)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) returning id::text`,
    [orderId, d.studio, d.state == null ? null : JSON.stringify(d.state), d.widthMm, d.heightMm, d.texts, d.message.trim().slice(0, 4000), d.previewKey, d.svgKey, d.pdfKey]);
  return rows[0]!.id as string;
}

export async function orderOfDesign(db: Database, designId: string): Promise<string | null> {
  return ((await db.query('select order_id::text from designs where id = $1', [designId])).rows[0]?.order_id as string | undefined) ?? null;
}
