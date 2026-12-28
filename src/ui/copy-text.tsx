'use client';

import { useRef, useState } from 'react';

export function CopyText({ text, label, button = 'Copy the message', rows = 12, primary }: { text: string; label: string; button?: string; rows?: number; primary?: boolean }) {
  const box = useRef<HTMLTextAreaElement>(null);
  const [said, say] = useState('');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(box.current!.value);
      say('Copied.');
    } catch {
      box.current?.select();
      say('Select the text and copy it yourself.');
    }
  };
  return (
    <>
      <label>{label}<textarea key={text} ref={box} defaultValue={text} rows={rows} /></label>
      <div className="row"><button className={primary ? 'button primary' : 'button'} type="button" onClick={copy}>{button}</button><span role="status">{said}</span></div>
    </>
  );
}
