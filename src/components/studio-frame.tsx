'use client';

import { useRef, useState } from 'react';
import type { Wishes } from '@/lib/personalization';

interface Design { svg: string; widthMm: number; heightMm: number; texts: string[]; mirrored?: boolean; warning?: string }
interface StudioPage {
  ready: Promise<void>;
  begin(options: Record<string, string>, wishes: Wishes): Promise<void> | void;
  getState(): unknown;
  setState(state: unknown): void;
  exportDesign(): Promise<Design> | Design;
}

// Offered first in the colour picker: warm white, neutral white, cool white, amber, red, green, blue, purple.
const LIGHTS = ['#ffcf94', '#fff1dc', '#e8f3ff', '#ffb347', '#ff6a5a', '#7dffa0', '#6fb4ff', '#c79bff'];

// Shows a design page and saves what it makes. See studios/README.md.
export function StudioFrame({ orderId, slug, page, options, wishes, asked, saved, glow, usual }: {
  orderId: string; slug: string; page: string; options: Record<string, string>; wishes: Wishes; asked: string; saved: { page: unknown } | null; glow: string; usual: string;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [color, setColor] = useState(glow);
  const [message, setMessage] = useState('');
  const [warning, setWarning] = useState('');
  const studio = () => (frame.current?.contentWindow as (Window & { Studio?: StudioPage }) | null)?.Studio;

  const load = async () => {
    try {
      const s = studio();
      if (!s) throw new Error('The design page did not load. Refresh this page.');
      await s.ready;
      if (saved) s.setState(saved.page);
      else await s.begin(options, wishes);
      setReady(true);
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'The design page did not load.');
    }
  };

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
        <h2>What they asked for</h2>
        <p className="pre asked" dir="auto">{asked || 'Nothing entered.'}</p>
        <label>Light colour in the picture<input type="color" list="lights" value={color} onChange={e => setColor(e.target.value)} /></label>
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
