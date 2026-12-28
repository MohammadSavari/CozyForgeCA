/* eslint-disable @next/next/no-img-element -- private pictures, which the image optimizer must not keep */

import { db } from '@/core/db';
import { currentDesign, readDesigns } from '@/features/orders/designs';
import { changesAsked, orderSettings, readComments, readOrder } from '@/features/orders/read';
import { isOpen, mayAskChange, mayExtend, undoUntil } from '@/features/orders/rules';
import type { Design } from '@/features/orders/types';
import { sizeText, stateText } from '@/features/orders/wording';
import { durationText } from '@/features/settings/duration';
import { fill } from '@/features/settings/text';
import { glowOf } from '@/features/studios/light';
import { ActionForm } from '@/ui/action-form';
import { Icon } from '@/ui/icons';
import { IdeaBox } from '@/ui/idea-box';
import { Lamp, SizeDrawing } from '@/ui/lamp';
import { LaserScene } from '@/ui/laser';
import { LocalText } from '@/ui/local-text';
import { Progress } from '@/ui/progress';
import { approve, extend, undo, write } from './actions';
import { Countdown } from './countdown';

const Picture = ({ design, name }: { design: Design; name: string }) => (
  <a href={`/files/${design.id}/preview`} target="_blank" rel="noopener">
    <img src={`/files/${design.id}/preview`} alt={name} />
  </a>
);

// What a customer sees. With "draft", the owner looks at it before sending: the buttons do nothing.
export async function CustomerView({ orderId, draft }: { orderId: string; draft?: Design }) {
  const [order, s, designs, comments, asked] = await Promise.all([
    readOrder(db(), orderId), orderSettings(db(), orderId), readDesigns(db(), orderId), readComments(db(), orderId), changesAsked(db(), orderId),
  ]);
  if (!order) return null;
  const now = new Date();
  const design = draft ?? currentDesign(designs);
  const name = order.customerName;
  const title = fill(s.title, { name });
  if (!design?.review) {
    return <section className="night show"><div className="stack"><h1>{title}</h1><p className="pre">{s.nothingYet}</p></div></section>;
  }

  const v = design.review;
  const only = draft !== undefined;
  const open = isOpen(v);
  const change = mayAskChange(v, asked);
  const older = v.rules.showOld ? designs.filter(d => d.number !== null && d.number < design.number!) : [];
  const undoEnd = order.step === null ? undoUntil(v) : null;
  const times = { deadline: v.deadline?.toISOString() ?? null, decided: v.decidedAt?.toISOString() ?? null };
  const size = sizeText(design.widthMm, design.heightMm);
  const id = <input type="hidden" name="design" value={design.id} />;
  const mayWrite = v.decision !== 'approved' || s.lateComments;

  return (
    <>
      <section className="night show">
        <Lamp light={s.lightSwitch} color={glowOf(design.state, s.glow)}><Picture design={design} name={title} /></Lamp>
        <div className="stack">
        <h1>{title}</h1>
        <Progress steps={v.rules.needsApproval ? [s.trackLook, s.trackAnswer, s.trackMake] : [s.trackLook, s.trackMake]} now={!v.rules.needsApproval ? 1 : v.decision === 'approved' ? 2 : v.decision === 'changes' ? 0 : 1} />
        <p className="status" role="status"><LocalText text={stateText(s, v)} times={times} zone={v.rules.zone} /></p>
        {v.decision === null && v.deadline && v.deadline > now && <Countdown key={v.deadline.getTime()} ms={v.deadline.getTime() - now.getTime()} total={v.limitMs} />}
        {v.decision === 'approved' && <LaserScene />}
        {undoEnd && undoEnd > now && (
          <ActionForm action={undo} disabled={only}>{id}<button className="button" type="submit">{s.undoButton}</button></ActionForm>
        )}
        {open && <a className="button primary" href="#answer">{s.answerLink}</a>}
        </div>
      </section>

      {open && <p className="pre lead">{s.intro}</p>}
      {(design.message || size || design.texts.length > 0) && (
        <div className="facts">
          {design.message && <section className="card wide-fact"><p className="pre lead">{design.message}</p></section>}
          {design.texts.length > 0 && (
            <section className="card">
              <h2 className="with-icon"><Icon name="text" /> {s.textsLabel}</h2>
              <ul className="texts">{design.texts.map((t, i) => <li key={i} dir="auto">{t}</li>)}</ul>
            </section>
          )}
          {size && (
            <section className="card">
              <h2 className="with-icon"><Icon name="size" /> {fill(s.sizeLabel, { size })}</h2>
              <SizeDrawing width={design.widthMm!} height={design.heightMm!} card={s.cardLabel} />
            </section>
          )}
        </div>
      )}

      <div className="answers" id="answer">
      {open && (
        <section className="card">
          <h2 className="with-icon"><Icon name="heart" /> {s.approveTitle}</h2>
          <ActionForm action={approve} disabled={only}>
            {id}
            {v.rules.checklist.map(line => (
              <label className="tick" key={line}><input type="checkbox" name="tick" required /> <span>{line}</span></label>
            ))}
            <button className="button primary" type="submit">{s.approveButton}</button>
          </ActionForm>
          {mayExtend(v) && (
            <ActionForm action={extend} disabled={only}>{id}<button className="button" type="submit">{fill(s.extendButton, { extra: durationText(v.rules.extendBy) })}</button></ActionForm>
          )}
        </section>
      )}

        <section className="card">
          <h2 className="with-icon"><Icon name="pencil" /> {comments.length > 0 || !open ? s.commentsTitle : s.changeTitle}</h2>
          {comments.length > 0 && (
            <ul className="comments">
              {comments.map(c => (
                <li key={c.id} className={c.author === 'customer' ? 'mine' : undefined}>
                  <p className="muted">{c.author === 'customer' ? name : s.shopName} · <LocalText text="{at}" times={{ at: c.createdAt.toISOString() }} zone={v.rules.zone} /></p>
                  <p className="pre" dir="auto">{c.body}</p>
                </li>
              ))}
            </ul>
          )}
          {mayWrite && (
            <ActionForm action={write} clear disabled={only}>
              {id}
              <IdeaBox name="body" label={s.commentLabel} ideas={change === 'no' ? [] : s.changeIdeas} required maxLength={4000} />
              <div className="row">
                {change !== 'no' && <button className="button" type="submit" name="kind" value="change">{s.changeButton}</button>}
                <button className="button" type="submit" name="kind" value="comment">{s.commentButton}</button>
              </div>
              {open && <p className="muted">{explain(v.rules.changeEffect, v.rules.commentPauses, change)}</p>}
            </ActionForm>
          )}
          {!mayWrite && <p className="muted">{s.commentsClosed}</p>}
        </section>
      </div>

      {older.length > 0 && (
        <section className="card">
          <h2>{s.versionsTitle}</h2>
          <ul className="versions">
            {older.map(d => <li key={d.id}><div className="stage"><Picture design={d} name={`Version ${d.number}`} /></div><p className="muted">Version {d.number}</p></li>)}
          </ul>
        </section>
      )}
      {!only && <form action="/sign-out" method="post"><button className="link" type="submit">{s.signOut}</button></form>}
    </>
  );
}

// Written from the rules themselves, so it is always true.
function explain(effect: 'stop' | 'pause' | 'run', commentPauses: boolean, change: 'yes' | 'extra' | 'no') {
  const asks = change === 'no' ? '' : { stop: 'Asking for a change stops the time until we send a new version. ', pause: 'Asking for a change pauses the time. ', run: 'Asking for a change does not stop the time. ' }[effect];
  return asks + (commentPauses ? 'A comment pauses the time until we answer.' : 'A comment alone does not stop the time.')
    + (change === 'extra' ? ' You have used all included changes, so this one is extra.' : '');
}
