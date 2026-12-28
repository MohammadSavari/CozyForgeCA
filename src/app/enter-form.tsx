'use client';

import { useEffect, useRef } from 'react';
import type { Action } from '@/core/form';
import { ActionForm } from '@/ui/action-form';

export function EnterForm({ action, label, button }: { action: Action; label: string; button: string }) {
  const field = useRef<HTMLInputElement>(null);
  // The link in our message carries the code after "#". It is taken out of the address at once.
  useEffect(() => {
    const code = window.location.hash.slice(1);
    if (!/^[A-Za-z0-9-]{10,12}$/.test(code) || !field.current) return;
    field.current.value = code;
    history.replaceState(null, '', '/');
    field.current.form?.requestSubmit();
  }, []);
  return (
    <ActionForm action={action}>
      <label>
        <span>{label}</span>
        <input ref={field} className="code-field" name="code" autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="XXXXX-XXXXX" required maxLength={30} />
      </label>
      <button className="button primary" type="submit">{button}</button>
    </ActionForm>
  );
}
