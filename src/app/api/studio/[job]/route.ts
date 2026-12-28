
import { ownerCall } from '@/features/access/session';
import { job, JobProblem } from '@/features/studios/python';

// Small jobs for the design pages: streets around a place, short map links, the name lamp.
export async function POST(request: Request, { params }: RouteContext<'/api/studio/[job]'>) {
  const refused = await ownerCall();
  if (refused) return refused;
  const name = (await params).job;
  if (name !== 'streets' && name !== 'maplink' && name !== 'lamp') return Response.json({ error: 'Not found' }, { status: 404 });
  const text = await request.text();
  if (text.length > 20_000) return Response.json({ error: 'Too much data' }, { status: 413 });
  try {
    return Response.json(await job(name, JSON.parse(text)));
  } catch (error) {
    if (error instanceof JobProblem) return Response.json({ error: error.message }, { status: 422 });
    console.error(error instanceof Error ? error.message : error);
    return Response.json({ error: 'Something went wrong on the server. Please check the values and try again.' }, { status: 500 });
  }
}
