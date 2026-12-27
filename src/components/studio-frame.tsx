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

// Shows a design page and saves what it makes. See studios/README.md.
export function StudioFrame({ orderId, slug, page, options, wishes, saved, glow }: {
  orderId: string; slug: string; page: string; options: Record<string, string>; wishes: Wishes; saved: { page: unknown } | null; glow: string;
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
        <label>Light colour in the picture<input type="color" value={color} onChange={e => setColor(e.target.value)} /></label>
        <label>Your words to the customer about this version<textarea value={message} onChange={e => setMessage(e.target.value)} maxLength={4000} /></label>
        {warning && <p className="problem" role="alert">{warning} Save again to accept it.</p>}
        <p className="problem" role="alert">{problem}</p>
        <button className="button primary" type="button" onClick={save} disabled={!ready || busy}>{busy ? 'Making the files…' : 'Save as a new version'}</button>
        <p className="muted">This makes the customer’s picture and the laser files, and takes up to a minute. The customer sees nothing until you send it.</p>
      </section>
    </div>
  );
}
