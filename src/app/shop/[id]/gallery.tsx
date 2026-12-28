'use client';

import { useState, type ReactNode } from 'react';

export function Gallery({ pictures }: { pictures: ReactNode[] }) {
  const [shown, show] = useState(0);
  return (
    <div className="photos">
      <div className="window photo">{pictures[shown]}</div>
      {pictures.length > 1 && (
        <div className="thumbs">
          {pictures.map((p, i) => <button key={i} type="button" className="stage" aria-label={`Picture ${i + 1}`} aria-pressed={i === shown} onClick={() => show(i)}>{p}</button>)}
        </div>
      )}
    </div>
  );
}
