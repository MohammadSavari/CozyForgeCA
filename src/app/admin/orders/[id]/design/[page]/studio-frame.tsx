'use client';

import { useEffect, useRef, useState } from 'react';
import type { Wishes } from '@/features/orders/personalization';
import type { Example } from '@/features/studios/examples';
import { ExamplePicture } from '@/features/studios/pictures';
import type { StudioPage } from '@/features/studios/studio-page';

// Offered first in the colour picker: warm white, very warm, neutral white, cool white, amber, red, green, blue, purple.
const LIGHTS = ['#ffecd1', '#ffcf94', '#fff8ef', '#e8f3ff', '#ffb347', '#ff6a5a', '#7dffa0', '#6fb4ff', '#c79bff'];

// Shows a design page and saves what it makes. See studios/README.md.
export function StudioFrame({ orderId, slug, page, options, wishes, asked, change, examples, saved, drawn, glow, usual }: {
  orderId: string; slug: string; page: string; options: Record<string, string>; wishes: Wishes; asked: string; change: string | null; examples: Example[]; saved: { page: unknown } | null; drawn: unknown; glow: string; usual: string;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [color, setColor] = useState(glow);
  const [message, setMessage] = useState('');
  const [before, setBefore] = useState<unknown>(null); // the design before an example was chosen
  const [note, setNote] = useState('');
  const [warning, setWarning] = useState('');
  const studio = () => (frame.current?.contentWindow as (Window & { Studio?: StudioPage }) | null)?.Studio;

  const start = (example: Example) => {
    const s = studio()!;
    const had = s.getState();
    if (before === null) setBefore(had);
    const said = s.useStyle(example.state, wishes);
    setNote(said || (JSON.stringify(s.getState()) === JSON.stringify(had) ? 'Your design already has this style.' : `Now in the style of “${example.title}”.`));
  };

  const begun = useRef<StudioPage>(null);
  const load = async () => {
    try {
      const s = studio();
      if (!s) throw new Error('The design page did not load. Refresh this page.');
      if (begun.current === s) return;
      begun.current = s;
      await s.ready;
      if (saved) s.setState(saved.page);
      else {
        await s.begin(options, wishes);
        const wanted = examples.find(e => e.title.toLowerCase() === wishes.style?.toLowerCase());
        if (wanted) start(wanted);
        if (drawn) {
          // It came from a stranger, so it may be damaged.
          try {
            s.setState(drawn);
            setNote('This is the design that the buyer made. Check the sizes and texts.');
          } catch {
            await s.begin(options, wishes);
            setProblem('The buyer’s own design could not be opened. Ask them about it.');
          }
        }
      }
      setReady(true);
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'The design page did not load.');
    }
  };

  // The design page can finish loading before this code runs, and then onLoad never comes.
  useEffect(() => {
    const timer = setTimeout(() => { if (studio()) void load(); });
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, at the start
  }, []);

  useEffect(() => {
    if (ready) studio()?.setLight?.(color);
  }, [ready, color]);

  const save = async () => {
    setBusy(true);
    setProblem('');
    try {
      const s = studio()!;
      const design = await s.exportDesign();
      if (design.warning && design.warning !== warning) {
        setWarning(design.warning); // shown once: saving again means it is accepted
        setBusy(false);
        return;
      }
      const response = await fetch(`/api/orders/${orderId}/studio`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...design, studio: slug, state: s.getState(), glow: color, message }),
      });
      const answer = await response.json() as { error?: string; to?: string };
      if (!response.ok) throw new Error(answer.error);
      window.location.assign(answer.to!);
    } catch (error) {
      setProblem(error instanceof Error && error.message ? error.message : 'The design was not saved.');
      setBusy(false);
    }
  };

  return (
    <div className="side">
      <iframe ref={frame} className="studio" src={`/studio/${page}`} title="Design page" onLoad={load} />
      <section className="card">
        {change !== null && <><h2>What to change</h2><blockquote className="pre" dir="auto">{change}</blockquote></>}
        <h2>What they asked for</h2>
        <p className="pre asked" dir="auto">{asked || 'Nothing entered.'}</p>
        {examples.length > 0 && (
          <>
            <h2>Start from an example</h2>
            <p className="muted">Takes its style. Your texts, places, dates and sizes stay as they are.</p>
            <div className="picks">
              {examples.map(e => <button key={e.slug} type="button" disabled={!ready || busy} onClick={() => start(e)} title={e.title}><ExamplePicture example={e} small /></button>)}
            </div>
            {note && <p role="status"><strong>{note}</strong></p>}
            {before !== null && <button className="link" type="button" onClick={() => { studio()!.setState(before); setBefore(null); setNote(''); }}>Back to what I had</button>}
          </>
        )}
        <label>Light of the lamp<input type="color" list="lights" value={color} onChange={e => setColor(e.target.value)} /></label>
        <datalist id="lights">{LIGHTS.map(c => <option key={c} value={c} />)}</datalist>
        {color !== usual && <button className="link" type="button" onClick={() => setColor(usual)}>Use the default colour</button>}
        <label>Your words to the customer about this version<textarea value={message} onChange={e => setMessage(e.target.value)} maxLength={4000} /></label>
        {warning && <p className="problem" role="alert">{warning} Save again to accept it.</p>}
        <p className="problem" role="alert">{problem}</p>
        <button className="button primary" type="button" onClick={save} disabled={!ready || busy}>{busy ? 'Making the files…' : 'Save as a new version'}</button>
        <p className="muted">This makes the customer’s picture and the laser files, and takes up to a minute. The customer sees nothing until you send it.</p>
      </section>
    </div>
  );
}
