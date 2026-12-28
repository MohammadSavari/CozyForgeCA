
import { db } from '@/core/db';
import { download, typeOf } from '@/core/files';
import { customerOrder, isOwner } from '@/features/access/session';
import { currentDesign, orderOfDesign, readDesigns } from '@/features/orders/designs';
import { readOrder } from '@/features/orders/read';

const none = () => new Response('Not found', { status: 404 });

// The owner may have every file. A customer only gets pictures of versions sent for their own order.
export async function GET(request: Request, { params }: RouteContext<'/files/[id]/[kind]'>) {
  const { id, kind } = await params;
  if (!/^\d{1,18}$/.test(id) || !['preview', 'svg', 'pdf'].includes(kind)) return none();
  const owner = await isOwner();
  const customer = kind === 'preview' ? await customerOrder() : null;
  if (!owner && !customer) return none();

  const orderId = await orderOfDesign(db(), id);
  if (!orderId || (!owner && orderId !== customer)) return none();
  const designs = await readDesigns(db(), orderId);
  const design = designs.find(d => d.id === id)!;
  if (!owner) {
    const current = currentDesign(designs);
    if (!current || design.number === null || (design.id !== current.id && !current.review!.rules.showOld)) return none();
  }

  const key = kind === 'preview' ? design.previewKey : kind === 'svg' ? design.svgKey : design.pdfKey;
  if (!key) return none();
  const tag = `"${id}-${kind}"`;
  const headers: Record<string, string> = { 'Content-Type': typeOf(key), 'Cache-Control': 'private, no-cache', ETag: tag };
  // The browser asks every time, so a picture is never shown after signing out. It is sent only once.
  if (kind === 'preview' && request.headers.get('if-none-match')?.includes(tag)) return new Response(null, { status: 304, headers });
  if (kind !== 'preview') {
    // Always a download: an uploaded SVG must never run as a page of this site.
    const name = (await readOrder(db(), orderId))!.customerName.normalize('NFKD').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'design';
    const approved = design.review?.decision === 'approved' ? '' : '-NOT-APPROVED';
    headers['Content-Disposition'] = `attachment; filename="${name}-order${orderId}-v${design.number ?? 'draft'}${approved}.${kind}"`;
    headers['Cache-Control'] = 'no-store';
  }
  return new Response(new Uint8Array(await download(key)), { headers });
}
