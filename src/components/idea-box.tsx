'use client';

import { useRef } from 'react';

// A text box with ideas above it. One tap adds an idea as a new line, ready to be completed.
export function IdeaBox({ name, label, hint, ideas, maxLength, value, rows, required }: {
  name: string; label: string; hint?: string; ideas: string[]; maxLength: number; value?: string; rows?: number; required?: boolean;
}) {
  const box = useRef<HTMLTextAreaElement>(null);
  const add = (idea: string) => {
    const b = box.current!;
    const before = b.value.trimEnd();
    b.value = `${before ? `${before}\n` : ''}${idea}: `.slice(0, maxLength);
    b.focus();
    b.setSelectionRange(b.value.length, b.value.length);
  };
  return (
    <div className="ideas-box">
      <label htmlFor={`box-${name}`}>{label}</label>
      {hint && <p className="muted">{hint}</p>}
      {ideas.length > 0 && (
        <div className="ideas">
          {ideas.map(i => <button key={i} type="button" onClick={() => add(i)}><span aria-hidden="true">+ </span>{i}</button>)}
        </div>
      )}
      <textarea ref={box} id={`box-${name}`} name={name} maxLength={maxLength} defaultValue={value} rows={rows} required={required} />
    </div>
  );
}
