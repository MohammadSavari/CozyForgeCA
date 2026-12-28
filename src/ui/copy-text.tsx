'use client';

import { useRef, useState } from 'react';

export function CopyText({ text, label }: { text: string; label: string }) {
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
      <label>{label}<textarea key={text} ref={box} defaultValue={text} rows={12} /></label>
      <div className="row"><button className="button" type="button" onClick={copy}>Copy the message</button><span role="status">{said}</span></div>
    </>
  );
}
