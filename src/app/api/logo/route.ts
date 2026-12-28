
import { db } from '@/core/db';
import { isPicture, kindOf, save } from '@/core/files';
import { ownerCall } from '@/features/access/session';
import { storeLogo } from '@/features/settings/store';

export async function POST(request: Request) {
  const refused = await ownerCall();
  if (refused) return refused;
  const file = (await request.formData()).get('logo');
  let key: string | null = null; // no file: remove the logo
  if (file instanceof File && file.size) {
    if (file.size > 2_000_000) return Response.json({ error: 'The logo must be smaller than 2 MB.' }, { status: 400 });
    const data = new Uint8Array(await file.arrayBuffer());
    const kind = kindOf(data);
    if (!kind || !isPicture(kind)) return Response.json({ error: 'The logo must be a PNG, JPG or WebP picture.' }, { status: 400 });
    key = await save('shop', kind, data);
  }
  await storeLogo(db(), key);
  return Response.json({ to: '/admin/settings' });
}
