/* eslint-disable @next/next/no-img-element -- private pictures, which the image optimizer must not keep */
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActionForm } from '@/components/action-form';
import { CopyText } from '@/components/copy-text';
import { FileForm } from '@/components/file-form';
import { StudioPicture } from '@/components/example';
import { Icon, Progress } from '@/components/graphics';
import { OrderFields } from '@/components/order-fields';
import { Badge, StateBadge } from '@/components/state-badge';
import { readLogins } from '@/lib/accounts';
import { db, transaction } from '@/lib/db';
import * as o from '@/lib/orders';
import { readProducts } from '@/lib/products';
import { undoUntil } from '@/lib/rules';
import { authSecret, requireOwner } from '@/lib/session';
import { nameAndColor } from '@/lib/settings';
import { siteAddress } from '@/lib/site';
import { messageToCopy, sizeText, span, when, whenExactly } from '@/lib/wording';
import { STUDIOS } from '../../../../../studios/index';
import { answer, changeOrder, chooseStep, control, newCode, removeOrder, send } from '../../actions';

export const metadata: Metadata = { title: 'Order' };

const EVENTS: Record<string, string> = {
  sent: 'Sent to the customer', opened: 'Opened by the customer', approved: 'Approved', changes: 'Change requested', expired: 'Time ran out, your decision',
  extended: 'Time extended', deadline: 'New deadline set', paused: 'Paused', resumed: 'Resumed', reopened: 'Opened for an answer again', undone: 'Approval undone', step: 'Step', settings: 'New settings applied',
};
const WHO = { customer: 'customer', owner: 'you', auto: 'automatic' };


export default async function OrderPage({ params }: PageProps<'/admin/orders/[id]'>) {
  await requireOwner();
  const { id } = await params;
  if (!(await o.readOrder(db(), id))) notFound();
  await transaction(t => o.settleOrder(t, id));
  const now = new Date();
  const [order, s, designs, comments, events, code, products] = [
    (await o.readOrder(db(), id))!, await o.orderSettings(db(), id), await o.readDesigns(db(), id), await o.readComments(db(), id),
    await o.readEvents(db(), id), await o.readOrderCode(db(), authSecret(), id), await readProducts(db()),
  ];
  const logins = await readLogins(db(), 10, id);
  await o.markRead(db(), id);

  const current = o.currentDesign(designs);
  const v = current?.review ?? null;
  const state = o.stateOf(v);
  const draft = designs[0] && designs[0].number === null ? designs[0] : null;
  const product = products.find(p => p.id === order.productId);
  const studio = STUDIOS.find(x => x.slug === product?.studio);
  const hidden = <input type="hidden" name="order" value={id} />;
  const ifSent = draft ? await o.reviewIfSent(db(), id, now) : null;
  const message = (review: NonNullable<typeof v>, number: number) =>
    messageToCopy(s, review, { name: order.customerName, code: code ?? '?????-?????', site: siteAddress(), number });
  const undoEnd = v && order.step === null ? undoUntil(v) : null;

  const needsDesign = !draft && (state === 'design' || state === 'changes');
  const makeCard = (
      <section className="card" id="make">
        <h2>Make {designs.length ? 'a new version' : 'the design'}</h2>
        <div className="choices">
          {[...STUDIOS].sort((a, b) => Number(b === studio) - Number(a === studio)).map(x => (
            <Link key={x.slug} className={`tile${x === studio ? ' chosen' : ''}`} href={`/admin/orders/${id}/design/${x.slug}`}><StudioPicture slug={x.slug} />{x.title}</Link>
          ))}
        </div>
        <details open={product?.studio === 'upload' && !designs.length}>
          <summary>Upload a design made elsewhere</summary>
          <FileForm to={`/api/orders/${id}/upload`} button="Save as a new version">
            <label>Picture for the customer (PNG, JPG or WebP)<input type="file" name="preview" accept="image/png,image/jpeg,image/webp" required /></label>
            <p className="muted">It is shown on a dark background, so a transparent picture needs light lines.</p>
            <div className="two">
              <label>Laser PDF, if ready<input type="file" name="pdf" accept="application/pdf,.pdf" /></label>
              <label>SVG, if ready<input type="file" name="svg" accept="image/svg+xml,.svg" /></label>
              <label>Width (mm)<input type="number" name="width" min="1" max="2000" step="any" /></label>
              <label>Height (mm)<input type="number" name="height" min="1" max="2000" step="any" /></label>
            </div>
            <label>Texts on the lamp, one per line, for the customer to check<textarea name="texts" maxLength={4000} /></label>
            <label>Your words to the customer about this version<textarea name="message" maxLength={4000} /></label>
          </FileForm>
        </details>
      </section>
  );
  const names = s.steps.map(line => nameAndColor(line).name);
  const at = state === 'approved' ? 3 + names.indexOf(order.step ?? '') + 1 : state === 'design' && !draft ? 0 : draft || state === 'changes' ? 1 : 2;

  const unread = comments.some(c => c.author === 'customer' && !c.readAt);
  // The one thing to do now, as a button at the top.
  const next: [string, string] | null = unread ? ['#comments', 'Read the new comment'] : draft ? ['#send', 'Send the design to the customer']
    : needsDesign ? [studio ? `/admin/orders/${id}/design/${studio.slug}` : '#make', state === 'changes' ? 'Make a new version' : 'Make the design']
    : state === 'expired' ? ['#answer', 'Decide yourself'] : state === 'approved' && !order.step && current?.pdfKey ? [`/files/${current.id}/pdf`, 'Get the laser PDF'] : null;
  const picture = designs[0];

  return (
    <>
      <section className="order-head mid">
      {picture ? <a className="stage" href={`/files/${picture.id}/preview`} target="_blank" rel="noopener"><img src={`/files/${picture.id}/preview`} alt="The newest design" /></a> : <StudioPicture slug={product?.studio ?? ''} />}
      <div className="stack">
      <div className="row between">
        <h1>{order.customerName}</h1>
        <StateBadge s={s} state={state} step={order.step} />
      </div>
      <p className="muted">
        {[`Order #${order.id}`, order.receiptId ? `Etsy ${order.receiptId}` : '', order.productName, order.item, order.quantity > 1 ? `${order.quantity} pieces` : '', when(order.createdAt, s.zone)].filter(Boolean).join(' · ')}
      </p>
      <Progress steps={['Design', 'Send', 'Answer', ...names]} now={Math.min(at, 2 + names.length)} done={at > 2 + names.length} />
      {next && <p><a className="button primary" href={next[0]}>{next[1]}</a></p>}
      </div>
      </section>
      {code === null && <p className="problem">The code cannot be read, because AUTH_SECRET has changed. Make a new code below.</p>}

      <div className="split">
      <div className="stack">
      {needsDesign && makeCard}
      {draft && ifSent && (
        <section className="card" id="send">
          <h2>Send version {ifSent.number} to the customer</h2>
          <p>1. Copy this message and send it to the customer on Etsy.</p>
          <CopyText label="Message" text={message(ifSent.review, ifSent.number)} />
          <p>2. Then press the button. The customer sees the design only from that moment{ifSent.review.deadline ? ', and their time starts' : ''}.</p>
          <div className="row">
            <ActionForm action={send}>{hidden}<input type="hidden" name="design" value={draft.id} /><button className="button primary" type="submit">I sent it</button></ActionForm>
            <Link className="button" href={`/admin/orders/${id}/preview`}>Preview as customer</Link>
          </div>
        </section>
      )}

      {v && current && (
        <section className="card" id="answer">
          <h2>Version {current.number}: {state === 'waiting' ? 'waiting for an answer' : state === 'changes' ? 'change requested' : state === 'expired' ? 'time is up, your decision' : `approved ${v.decidedBy === 'customer' ? 'by the customer' : v.decidedBy === 'auto' ? 'automatically' : 'by you'}`}</h2>
          {v.decision === null && (
            <p>
              {v.paused ? `Paused with ${span(v.leftMs ?? v.limitMs)} left${v.paused === 'comment' ? ', until you answer the comment' : v.paused === 'changes' ? ', because a change was requested' : ''}.`
                : !v.deadline ? 'The time starts when the customer opens the page.'
                : v.deadline > now ? <>{span(v.deadline.getTime() - now.getTime())} left, until {when(v.deadline, s.zone)}. Then: {v.rules.atEnd === 'approve' && (v.openedAt || v.rules.unopened === 'approve') ? 'approved automatically' : v.rules.unopened === 'wait' && !v.openedAt ? 'waits until it is opened' : 'you decide'}.</>
                : 'The time is up, but it waits until the customer opens the page.'}
              {!v.openedAt && <strong> Not opened yet.</strong>}
            </p>
          )}
          {v.decidedAt && <p>{when(v.decidedAt, s.zone)}</p>}
          {undoEnd && undoEnd > now && <p><strong>Wait before engraving:</strong> the customer can undo this until {when(undoEnd, s.zone)}.</p>}
          {state === 'approved' ? (
            <>
              <p className="row">
                {!current.pdfKey && !current.svgKey && 'No laser files were added to this version.'}
                {current.pdfKey && <a className="button primary" href={`/files/${current.id}/pdf`}><Icon name="laser" size={20} /> Laser PDF, actual size</a>}
                {current.svgKey && <a className="button" href={`/files/${current.id}/svg`}>SVG</a>}
              </p>
              <ActionForm action={chooseStep} className="row">
                {hidden}
                {s.steps.map(line => {
                  const { name } = nameAndColor(line);
                  return <button key={line} className="button" type="submit" name="step" value={name} aria-pressed={order.step === name}><Badge line={line} />{order.step === name && ' ✓'}</button>;
                })}
                {order.step && <button className="link" type="submit" name="step" value="">Clear the step</button>}
              </ActionForm>
            </>
          ) : null}
          <details>
            <summary>Change the time or decide yourself</summary>
            <div className="stack">
              <ActionForm action={control} className="row">
                {hidden}
                {v.decision === null && !v.paused && <button className="button" type="submit" name="do" value="pause">Pause</button>}
                {v.paused && <button className="button" type="submit" name="do" value="resume">Resume</button>}
                {v.decision !== 'approved' && <button className="button" type="submit" name="do" value="approve">Approve it myself</button>}
                {v.decision && <button className="button" type="submit" name="do" value="reopen">Ask for an answer again</button>}
              </ActionForm>
              {v.decision !== 'approved' && (
                <>
                  <ActionForm action={control} className="row">
                    {hidden}<input type="hidden" name="do" value="extend" />
                    <label>More time<input type="number" name="amount" min="1" step="any" defaultValue="1" required /></label>
                    <label>Unit<select name="unit" defaultValue="days"><option>minutes</option><option>hours</option><option>days</option></select></label>
                    <button className="button" type="submit">Add</button>
                  </ActionForm>
                  <ActionForm action={control} className="row">
                    {hidden}<input type="hidden" name="do" value="deadline" />
                    <label>Exact deadline ({s.zone})<input type="datetime-local" name="at" required /></label>
                    <button className="button" type="submit">Set</button>
                  </ActionForm>
                </>
              )}
            </div>
          </details>
          <details><summary>Message for this version</summary><CopyText label="Message" text={message(v, current.number!)} /></details>
        </section>
      )}

      <section className="card" id="comments">
        <h2>Comments</h2>
        {comments.length === 0 ? <p className="muted">None yet.</p> : (
          <ul className="comments">
            {comments.map(c => (
              <li key={c.id} className={c.author === 'owner' ? 'mine' : undefined}>
                <p className="muted">{c.author === 'owner' ? 'You' : order.customerName}{c.number ? ` · version ${c.number}` : ''} · {when(c.createdAt, s.zone)}{c.author === 'customer' && !c.readAt && <> <span className="count">new</span></>}</p>
                {c.kind === 'change' && <p><strong>Asks for a change:</strong></p>}
                <p className="pre" dir="auto">{c.body}</p>
              </li>
            ))}
          </ul>
        )}
        <ActionForm action={answer} clear>
          {hidden}
          <label>Your answer<textarea name="body" required maxLength={4000} /></label>
          <p className="muted">The customer sees it on their page. They get no notification, so also tell them on Etsy.</p>
          <button className="button" type="submit">Answer</button>
        </ActionForm>
      </section>

      {!needsDesign && makeCard}
      {designs.length > 0 && (
        <section className="card" id="versions">
          <h2>All versions</h2>
          <ul className="versions">
            {designs.map(d => (
              <li key={d.id}>
                <div className="stage"><a href={`/files/${d.id}/preview`} target="_blank" rel="noopener"><img src={`/files/${d.id}/preview`} alt={d.number ? `Version ${d.number}` : 'Not sent'} /></a></div>
                <p><strong>{d.number ? `Version ${d.number}` : d === draft ? 'Not sent yet' : 'Never sent'}</strong></p>
                <p className="muted">{[sizeText(d.widthMm, d.heightMm), when(d.createdAt, s.zone)].filter(Boolean).join(' · ')}</p>
                {d.state !== null && <p><Link href={`/admin/orders/${id}/design/${d.studio}?from=${d.id}`}>Open and change</Link></p>}
                {(d.pdfKey || d.svgKey) && <p className="muted">{d.pdfKey && <a href={`/files/${d.id}/pdf`}>PDF</a>} {d.svgKey && <a href={`/files/${d.id}/svg`}>SVG</a>}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}

      </div>
      <aside className="stack">
      <section className="card">
        <h2>Personalization</h2>
        <p className="pre" dir="auto">{order.personalization || 'Nothing entered.'}</p>
        {order.note && <><h3>Private note</h3><p className="pre">{order.note}</p></>}
        <details>
          <summary>Change these details</summary>
          <ActionForm action={changeOrder}>{hidden}<OrderFields products={products} order={order} /><button className="button" type="submit">Save</button></ActionForm>
        </details>
      </section>

      <section className="card">
        <h2>Access and settings</h2>
        <p>Code: <strong>{code ?? 'unknown'}</strong></p>
        <p>{logins.length ? 'The customer was here:' : 'The customer has not signed in yet.'}</p>
        {logins.length > 0 && <ul className="history">{logins.map((l, i) => <li key={i}>{whenExactly(l.at, s.zone)} · {l.kind === 'visit' ? 'came back' : 'signed in'}</li>)}</ul>}
        <div className="row">
          <Link className="button" href={`/admin/orders/${id}/settings`}>Settings for this order only{Object.keys(order.settings).length ? ` (${Object.keys(order.settings).length} own)` : ''}</Link>
          <ActionForm action={newCode}>{hidden}<button className="button" type="submit">Replace the code</button></ActionForm>
        </div>
      </section>

      <details className="card">
        <summary>History</summary>
        <ul className="history">
          {events.map((e, i) => <li key={i}>{when(e.at, s.zone)} · {EVENTS[e.kind] ?? e.kind}{e.kind === 'step' ? `: ${e.detail}` : e.detail ? ` (${e.detail})` : ''}{e.number ? ` · version ${e.number}` : ''} · {WHO[e.who]}</li>)}
          <li>{when(order.createdAt, s.zone)} · Order added</li>
        </ul>
      </details>
      <details className="card">
        <summary>Delete this order</summary>
        <ActionForm action={removeOrder}>
          {hidden}<p>This deletes the order, its designs, files and comments, and the customer’s code stops working. It cannot be undone.</p>
          <button className="button danger" type="submit">Delete order #{order.id} for {order.customerName}</button>
        </ActionForm>
      </details>
      </aside>
      </div>
    </>
  );
}
