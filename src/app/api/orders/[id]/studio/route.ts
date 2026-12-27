import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { db, transaction } from '@/lib/db';
import { save } from '@/lib/files';
import { orderSettings, readOrder, saveDesign } from '@/lib/orders';
import { job, JobProblem } from '@/lib/python';
import { ownerCall, shop } from '@/lib/session';
import { STUDIOS } from '../../../../../../studios/index';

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
  const glow = typeof d.glow === 'string' && /^#[0-9a-f]{6}$/i.test(d.glow) ? d.glow : (await orderSettings(db(), id)).glow;

  const folder = await mkdtemp(path.join(tmpdir(), 'design-'));
  try {
    await job('laser', { svg: d.svg, folder, glow, back: s.stage, mirrored: d.mirrored === true });
    const [preview, svg, pdf] = await Promise.all(['preview.png', 'design.svg', 'design.pdf'].map(f => readFile(path.join(/* turbopackIgnore: true */ folder, f)))) as [Buffer, Buffer, Buffer];
    let keys;
    try {
      keys = { previewKey: await save(id, 'png', preview), svgKey: await save(id, 'svg', svg), pdfKey: await save(id, 'pdf', pdf) };
    } catch (error) {
      console.error('The files were not stored:', error instanceof Error ? error.message : error);
      return problem('The laser files were made but could not be stored. Check the B2_ variables and the Backblaze key.', 502);
    }
    const design = {
      studio: d.studio as string, state: { page: d.state, glow }, widthMm: mm(d.widthMm), heightMm: mm(d.heightMm),
      texts: Array.isArray(d.texts) ? d.texts.map(t => String(t).slice(0, 300)).filter(Boolean).slice(0, 20) : [],
      message: typeof d.message === 'string' ? d.message : '', ...keys,
    };
    await transaction(t => saveDesign(t, id, design));
    return Response.json({ to: `/admin/orders/${id}` });
  } catch (error) {
    if (error instanceof JobProblem) return problem(error.message, 422);
    console.error('A design was not saved:', error instanceof Error ? error.message : error);
    return problem('The laser files could not be made. Please try again.', 500);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}
