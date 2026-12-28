
import { limiter, queue } from '@/core/limit';
import { networkOf } from '@/features/access/accounts';
import { isOwner, networkAddress, otherSite } from '@/features/access/session';
import { isOpen } from '@/features/settings/shop';
import { job, JobProblem } from '@/features/studios/python';

const HOUR = 3_600_000;
// The design pages that need each job, and how often visitors may start it. The streets come from free public servers.
const JOBS = {
  streets: { pages: ['map'], allowed: limiter(40, 300, HOUR) },
  maplink: { pages: ['map', 'sky'], allowed: limiter(30, 300, HOUR) },
  lamp: { pages: ['name-lamp'], allowed: limiter(300, 3000, HOUR) },
};
const inTurn = queue(2, 8); // visitors wait for each other, never the owner

// Small jobs for the design pages: streets around a place, short map links, the name lamp.
export async function POST(request: Request, { params }: RouteContext<'/api/studio/[job]'>) {
  const refused = await otherSite();
  if (refused) return refused;
  const name = (await params).job;
  if (name !== 'streets' && name !== 'maplink' && name !== 'lamp') return Response.json({ error: 'Not found' }, { status: 404 });
  const owner = await isOwner();
  if (!owner) {
    if (!(await Promise.all(JOBS[name].pages.map(isOpen))).includes(true)) return Response.json({ error: 'Please sign in again.' }, { status: 401 });
    if (!JOBS[name].allowed(networkOf(await networkAddress()))) return Response.json({ error: 'That was a lot of drawing. Please try again in a while.' }, { status: 429 });
  }
  const text = await request.text();
  if (text.length > 20_000) return Response.json({ error: 'Too much data' }, { status: 413 });
  try {
    const input: unknown = JSON.parse(text);
    const answer = owner ? await job(name, input) : await inTurn(() => job(name, input));
    return answer === null ? Response.json({ error: 'Many people are drawing right now. Please try again in a moment.' }, { status: 503 }) : Response.json(answer);
  } catch (error) {
    if (error instanceof JobProblem) return Response.json({ error: error.message }, { status: 422 });
    console.error(error instanceof Error ? error.message : error);
    return Response.json({ error: 'Something went wrong on the server. Please check the values and try again.' }, { status: 500 });
  }
}
