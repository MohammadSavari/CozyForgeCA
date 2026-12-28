import { db, transaction } from '@/core/db';
import { ownerCall } from '@/features/access/session';
import { saveDesign } from '@/features/orders/designs';
import { orderSettings, readOrder } from '@/features/orders/read';
import { shop } from '@/features/settings/shop';
import { makeLaserFiles } from '@/features/studios/laser-files';
import { JobProblem } from '@/features/studios/python';
import { STUDIOS } from '@/features/studios/studios';

const problem = (error: string, status = 400) => Response.json({ error }, { status });

// Saves a design from a design page: makes the laser files and the picture for the customer.
export async function POST(request: Request, { params }: RouteContext<'/api/orders/[id]/studio'>) {
  const refused = await ownerCall();
  if (refused) return refused;
  const { id } = await params;
  if (!(await readOrder(db(), id))) return problem('This order no longer exists.', 404);
  const text = await request.text();
  if (text.length > 60_000_000) return problem('The design is too large.', 413);
  const d = JSON.parse(text) as Record<string, unknown>;
  const mm = (v: unknown) => (typeof v === 'number' && v > 0 && v <= 2000 ? v : null);
  if (typeof d.svg !== 'string' || !STUDIOS.some(s => s.slug === d.studio)) return problem('Nothing to save.');
  const s = await shop();
  const usual = (await orderSettings(db(), id)).glow;
  const glow = typeof d.glow === 'string' && /^#[0-9a-f]{6}$/i.test(d.glow) ? d.glow.toLowerCase() : usual;

  try {
    const files = await makeLaserFiles(id, { svg: d.svg, glow, back: s.stage, mirrored: d.mirrored === true });
    const design = {
      studio: d.studio as string, state: { page: d.state, glow, back: s.stage, ownGlow: glow !== usual }, widthMm: mm(d.widthMm), heightMm: mm(d.heightMm),
      texts: Array.isArray(d.texts) ? d.texts.map(t => String(t).slice(0, 300)).filter(Boolean).slice(0, 20) : [],
      message: typeof d.message === 'string' ? d.message : '', ...files,
    };
    await transaction(t => saveDesign(t, id, design));
    return Response.json({ to: `/admin/orders/${id}` });
  } catch (error) {
    if (error instanceof JobProblem) return problem(error.message, error.status);
    console.error('A design was not saved:', error instanceof Error ? error.message : error);
    return problem('The laser files could not be made. Please try again.', 500);
  }
}
