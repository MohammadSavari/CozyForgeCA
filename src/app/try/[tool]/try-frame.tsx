'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import type { Example } from '@/features/studios/examples';
import { keepOwnDesign, readOwnDesign } from '@/features/studios/own-design';
import { ExamplePicture } from '@/features/studios/pictures';
import type { StudioPage } from '@/features/studios/studio-page';

// A design page in the hands of a visitor. Only this browser knows the design, until it is ordered.
export function TryFrame({ slug, page, options, examples, glow, order, texts }: {
  slug: string; page: string; options: Record<string, string>; examples: Example[]; glow: string; order: string | null; texts: { text: string; order: string; privacy: string };
}) {
  const router = useRouter();
  const frame = useRef<HTMLIFrameElement>(null), begun = useRef<StudioPage>(null);
  const [ready, setReady] = useState(false);
  const [problem, setProblem] = useState('');
  const studio = () => (frame.current?.contentWindow as (Window & { Studio?: StudioPage }) | null)?.Studio;

  const load = async () => {
    try {
      const s = studio();
      if (!s) throw new Error('This page did not load. Please refresh it.');
      if (begun.current === s) return;
      begun.current = s;
      frame.current!.contentDocument!.body.classList.add('visitor'); // hides what only the workshop needs
      await s.ready;
      const own = readOwnDesign(slug);
      if (own) s.setState(own.state);
      else await s.begin(options, {});
      s.setLight?.(glow);
      setReady(true);
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'This page did not load.');
    }
  };
  // The design page can finish loading before this code runs, and then onLoad never comes.
  useEffect(() => {
    const timer = setTimeout(() => { if (studio()) void load(); });
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, at the start
  }, []);

  return (
    <div className="side">
      <iframe ref={frame} className="studio" src={`/studio/${page}`} title="Design page" onLoad={load} />
      <section className="card">
        <p className="pre">{texts.text}</p>
        {examples.length > 0 && (
          <>
            <h2>Start from an example</h2>
            <div className="picks">{examples.map(e => <button key={e.slug} type="button" disabled={!ready} title={e.title} onClick={() => { studio()!.useStyle(e.state, {}); }}><ExamplePicture example={e} small /></button>)}</div>
          </>
        )}
        <p className="problem" role="alert">{problem}</p>
        {order && <button className="button primary" type="button" disabled={!ready} onClick={() => { keepOwnDesign({ studio: slug, state: studio()!.getState() }); router.push(order); }}>{texts.order}</button>}
        {texts.privacy && <p className="muted pre">{texts.privacy}</p>}
      </section>
    </div>
  );
}
