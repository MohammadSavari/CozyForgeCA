'use client';

import { useState, type FormEvent, type ReactNode } from 'react';

// Sends files to an address of this site, then goes where the answer says.
export function FileForm({ to, children, button }: { to: string; children: ReactNode; button: string }) {
  const [state, setState] = useState<{ busy?: boolean; problem?: string }>({});
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const body = new FormData(event.currentTarget);
    setState({ busy: true });
    try {
      const response = await fetch(to, { method: 'POST', body });
      const answer = await response.json() as { error?: string; to?: string };
      if (!response.ok) throw new Error(answer.error);
      window.location.assign(answer.to!);
    } catch (error) {
      setState({ problem: error instanceof Error && error.message ? error.message : 'The files could not be sent.' });
    }
  };
  return (
    <form className="form" onSubmit={submit}>
      {children}
      <p className="problem" role="alert">{state.problem}</p>
      <button className="button" type="submit" disabled={state.busy}>{state.busy ? 'Sending…' : button}</button>
    </form>
  );
}
