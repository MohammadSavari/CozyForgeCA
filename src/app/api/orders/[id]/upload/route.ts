
import { transaction } from '@/core/db';
import { isPicture, kindOf, save } from '@/core/files';
import { ownerCall } from '@/features/access/session';
import { saveDesign } from '@/features/orders/designs';
import { readOrder } from '@/features/orders/read';

const MAX = 30_000_000;
const problem = (error: string) => Response.json({ error }, { status: 400 });

// A design made elsewhere: a picture for the customer, and the laser files if there are any.
export async function POST(request: Request, { params }: RouteContext<'/api/orders/[id]/upload'>) {
  const refused = await ownerCall();
  if (refused) return refused;
  const { id } = await params;
  if (Number(request.headers.get('content-length')) > 3 * MAX) return problem('The files are too large.');
  if (!(await transaction(t => readOrder(t, id)))) return problem('This order no longer exists.');
  const form = await request.formData();

  const read = async (name: string) => {
    const file = form.get(name);
    if (!(file instanceof File) || !file.size) return null;
    if (file.size > MAX) throw new Error('Each file must be smaller than 30 MB.');
    const data = new Uint8Array(await file.arrayBuffer());
    return { data, kind: kindOf(data) };
  };
  let files;
  try {
    files = { preview: await read('preview'), svg: await read('svg'), pdf: await read('pdf') };
  } catch (error) {
    return problem((error as Error).message);
  }
  const { preview, svg, pdf } = files;
  if (!preview?.kind || !isPicture(preview.kind)) return problem('Choose a PNG, JPG or WebP picture for the customer.');
  if (svg && svg.kind !== 'svg') return problem('The SVG file is not an SVG.');
  if (pdf && pdf.kind !== 'pdf') return problem('The PDF file is not a PDF.');
  const mm = (name: string) => {
    const value = Number(form.get(name));
    return Number.isFinite(value) && value > 0 && value <= 2000 ? value : null;
  };
  const text = (name: string) => String(form.get(name) ?? '').slice(0, 4000);

  const design = {
    studio: 'upload', state: null, widthMm: mm('width'), heightMm: mm('height'),
    texts: text('texts').split('\n').map(t => t.trim()).filter(Boolean), message: text('message'),
    previewKey: await save(id, preview.kind, preview.data),
    svgKey: svg ? await save(id, 'svg', svg.data) : null, pdfKey: pdf ? await save(id, 'pdf', pdf.data) : null,
  };
  await transaction(t => saveDesign(t, id, design));
  return Response.json({ to: `/admin/orders/${id}` });
}
