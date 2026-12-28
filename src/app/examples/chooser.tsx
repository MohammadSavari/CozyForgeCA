'use client';

import { useState } from 'react';
import { fontsFor, mixed, orderText, SECOND } from '@/features/studios/choosing';
import type { Choice, Example } from '@/features/studios/examples';
import { lookKey } from '@/features/studios/live';
import { ExamplePicture, StudioIcon } from '@/features/studios/pictures';
import type { Occasion } from '@/features/studios/studios';
import { CopyText } from '@/ui/copy-text';
import { Stand } from '@/ui/lamp';
import { LiveLamp } from './live-lamp';

export interface Item extends Omit<Example, 'state'> { font: string; words: string; second: string }
type Texts = Record<'momentsTitle' | 'occasionsTitle' | 'notSure' | 'examplesPick' | 'examplesMore' | 'pickButton' | 'choicesTitle' | 'choicesText' | 'yourWords' | 'secondWords' | 'fontTitle' | 'asShown' | 'orderTitle' | 'orderText' | 'orderCopy', string>;

// First who it is for, then the occasion (or "not sure"), then a lamp, then their own words on it. One question at a time, and each has a safe answer already.
// What a visitor types stays in the browser.
export function Chooser({ live, moments, start, startOccasion, first, kinds, choices, fonts, feel, texts: s }: {
  live: boolean; moments: { slug: string; title: string; occasions: (Occasion & { examples: Item[] })[] }[]; start: string; startOccasion: string; first: number; kinds: { slug: string; title: string; asks: string[] }[];
  choices: Pick<Choice, 'title' | 'for' | 'labels'>[]; fonts: string[]; feel: Record<string, string>; texts: Texts;
}) {
  const [moment, setMoment] = useState(start);
  const [occasion, setOccasion] = useState(startOccasion);
  const [shown, setShown] = useState(first);
  const [lamp, setLamp] = useState<Item | null>(null);
  const [words, setWords] = useState('');
  const [second, setSecond] = useState('');
  const [font, setFont] = useState<string | null>(null);
  const [changes, setChanges] = useState<Record<string, string>>({});
  const { occasions } = moments.find(m => m.slug === moment)!;
  const now = occasions.find(o => o.slug === occasion);
  const examples = now ? now.examples : mixed(occasions.flatMap(o => o.examples), e => e.occasion);
  const kind = kinds.find(k => k.slug === lamp?.studio);

  const choose = (e: Item) => { setLamp(e); setFont(null); setChanges({}); };
  const offered = lamp ? fontsFor(lamp.font, words || lamp.words, fonts) : [];
  const chosen = font && offered.includes(font) ? font : offered[0]!;
  const mine = choices.filter(c => lamp && c.for.includes(lamp.studio));

  const text = words.trim() || lamp?.words || '';
  // Once somebody writes their own message, the names of the example are gone: the lamp shows what will be engraved.
  const under = !kind?.asks.includes(SECOND) ? '' : second.trim() || (words.trim() ? '' : lamp?.second ?? '');

  return (
    <>
      <fieldset className="moments">
        <legend>{s.momentsTitle}</legend>
        {moments.map(m => <label key={m.slug} className="chip"><input type="radio" name="moment" checked={m.slug === moment} onChange={() => { setMoment(m.slug); setOccasion(''); setShown(first); }} />{m.title}</label>)}
      </fieldset>
      <fieldset className="moments small">
        <legend>{s.occasionsTitle}</legend>
        {[{ slug: '', title: s.notSure }, ...occasions].map(o => <label key={o.slug} className="chip"><input type="radio" name="occasion" checked={o.slug === occasion} onChange={() => { setOccasion(o.slug); setShown(first); }} />{o.title}</label>)}
        <p className="cue muted" role="status">{now?.cue}</p>
      </fieldset>
      <div>
        <ul>
          {examples.slice(0, shown).map((e, i) => (
            <li key={e.slug} className={e.slug === lamp?.slug ? 'chosen' : undefined}>
              <figure className="window">{i === 0 && s.examplesPick && <span className="badge">{s.examplesPick}</span>}<div className="lamp-body"><ExamplePicture example={e} /><Stand /></div></figure>
              <div>
                <h2>{e.title}</h2>
                <p className="muted with-icon"><StudioIcon slug={e.studio} /> {kinds.find(k => k.slug === e.studio)?.title}</p>
                <p className="muted">{e.text}</p>
              </div>
              <a className="button" href="#yours" aria-label={`${s.pickButton}: ${e.title}`} aria-current={e.slug === lamp?.slug || undefined} onClick={() => choose(e)}>{s.pickButton}</a>
            </li>
          ))}
        </ul>
        {examples.length > shown && <button className="button more" type="button" onClick={() => setShown(shown + first)}>{s.examplesMore}</button>}
      </div>

      <section id="yours" className="yours" hidden={!lamp}>
        {lamp && kind && (
          <>
            <figure className={live ? 'window follows' : 'window'}><div className="lamp-body">
              {live ? <LiveLamp key={lamp.slug} example={lamp} words={text} second={under} font={chosen} look={lookKey(mine.map(c => changes[c.title] ?? null))} changed={text !== lamp.words || (kind.asks.includes(SECOND) && under !== lamp.second) || chosen !== lamp.font || Object.keys(changes).length > 0} />
                : <ExamplePicture example={lamp} />}
              <Stand />
            </div><figcaption>{lamp.title}</figcaption></figure>
            <div className="stack">
              <h2>{s.choicesTitle}</h2>
              <p className="pre">{s.choicesText}</p>
              <label>{s.yourWords}<input value={words} onChange={e => setWords(e.target.value)} maxLength={40} placeholder={lamp.words} dir="auto" autoComplete="off" /></label>
              {kind.asks.includes(SECOND) && <label>{s.secondWords}<input value={second} onChange={e => setSecond(e.target.value)} maxLength={60} placeholder={lamp.second} dir="auto" autoComplete="off" /></label>}
              <fieldset className="lettering">
                <legend>{s.fontTitle}</legend>
                {offered.map(f => (
                  <label key={f} className="window">
                    <input type="radio" name="font" checked={f === chosen} onChange={() => setFont(f)} />
                    <span className="sample" data-font={f} dir="auto">{text}</span>
                    <span className="muted">{feel[f] ?? f}{f === lamp.font && ` · ${s.asShown}`}</span>
                  </label>
                ))}
              </fieldset>
              {mine.map(c => (
                <fieldset key={c.title} className="moments small">
                  <legend>{c.title}</legend>
                  {[null, ...c.labels].map(l => (
                    <label key={l ?? ''} className="chip"><input type="radio" name={c.title} checked={(changes[c.title] ?? null) === l}
                      onChange={() => setChanges(before => Object.fromEntries([...Object.entries(before).filter(([k]) => k !== c.title), ...(l ? [[c.title, l]] : [])]))} />{l ?? s.asShown}</label>
                  ))}
                </fieldset>
              ))}
              <h2>{s.orderTitle}</h2>
              <p className="pre">{s.orderText}</p>
              <CopyText label={lamp.title} button={s.orderCopy} primary rows={kind.asks.length + 4} text={orderText(lamp.title, kind.asks, words, second, chosen === lamp.font ? null : chosen, Object.entries(changes))} />
            </div>
          </>
        )}
      </section>
    </>
  );
}
