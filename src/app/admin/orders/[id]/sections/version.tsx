import { span, when } from '@/features/orders/wording';
import { nameAndColor } from '@/features/settings/text';
import { ActionForm } from '@/ui/action-form';
import { CopyText } from '@/ui/copy-text';
import { Icon } from '@/ui/icons';
import { Badge } from '../../../state-badge';
import { chooseStep, control } from '../../actions';
import type { OrderView } from '../load';
import { OrderId } from './order-id';

// The version the customer sees: time left, answer, laser files and steps.
export function CurrentVersion({ view }: { view: OrderView }) {
  const { id, now, order, s, current, v, state, message, undoEnd } = view;
  if (!v || !current) return null;
  return (
    <section className="card" id="answer">
      <h2>Version {current.number}: {state === 'waiting' ? 'waiting for an answer' : state === 'changes' ? 'change requested' : state === 'expired' ? 'time is up, your decision' : !v.rules.needsApproval ? 'final, no approval needed' : `approved ${v.decidedBy === 'customer' ? 'by the customer' : v.decidedBy === 'auto' ? 'automatically' : 'by you'}`}</h2>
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
            <OrderId id={id} />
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
            <OrderId id={id} />
            {v.decision === null && !v.paused && <button className="button" type="submit" name="do" value="pause">Pause</button>}
            {v.paused && <button className="button" type="submit" name="do" value="resume">Resume</button>}
            {v.decision !== 'approved' && <button className="button" type="submit" name="do" value="approve">Approve it myself</button>}
            {v.decision && <button className="button" type="submit" name="do" value="reopen">Ask for an answer again</button>}
          </ActionForm>
          {v.decision !== 'approved' && (
            <>
              <ActionForm action={control} className="row">
                <OrderId id={id} /><input type="hidden" name="do" value="extend" />
                <label>More time<input type="number" name="amount" min="1" step="any" defaultValue="1" required /></label>
                <label>Unit<select name="unit" defaultValue="days"><option>minutes</option><option>hours</option><option>days</option></select></label>
                <button className="button" type="submit">Add</button>
              </ActionForm>
              <ActionForm action={control} className="row">
                <OrderId id={id} /><input type="hidden" name="do" value="deadline" />
                <label>Exact deadline ({s.zone})<input type="datetime-local" name="at" required /></label>
                <button className="button" type="submit">Set</button>
              </ActionForm>
            </>
          )}
        </div>
      </details>
      <details><summary>Message for this version</summary><CopyText label="Message" text={message(v, current.number!)} /></details>
    </section>
  );
}
