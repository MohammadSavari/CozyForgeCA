'use client';

import { startTransition, useActionState, useRef, type FormEvent, type ReactNode } from 'react';

export interface Answer { problem?: string; done?: string }
export type Action = (before: Answer, form: FormData) => Promise<Answer>;

// A form that shows what the server answered. What was typed stays when there is a problem.
export function ActionForm({ action, children, className = 'form', clear, disabled }: {
  action: Action; children: ReactNode; className?: string; clear?: boolean; disabled?: boolean;
}) {
  const form = useRef<HTMLFormElement>(null);
  const [answer, send, busy] = useActionState(async (before: Answer, data: FormData) => {
    const next = await action(before, data);
    if (clear && !next?.problem) form.current?.reset();
    return next ?? {};
  }, {});
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter);
    startTransition(() => send(data));
  };
  return (
    <form ref={form} className={className} onSubmit={submit}>
      <fieldset className="plain" disabled={busy || disabled}>{children}</fieldset>
      <p className="problem" role="alert">{answer.problem}</p>
      {answer.done && <p role="status">{answer.done}</p>}
    </form>
  );
}
