'use client';

import { useEffect, useState } from 'react';
import type { Example } from '@/features/studios/examples';
import { drawLive, secondFont, unpack, type Engine, type LiveFile, type Tools } from '@/features/studios/live';
import { ExamplePicture } from '@/features/studios/pictures';

const url = (file: string) => `/examples/live/${file}`;
async function read<T>(file: string): Promise<T> {
  const answer = await fetch(url(file));
  if (!answer.ok) throw new Error(`${file}: ${answer.status}`);
  return await answer.json() as T;
}
const script = (file: string) => new Promise<void>((resolve, reject) => {
  const tag = document.createElement('script');
  tag.src = url(file);
  tag.onload = () => resolve();
  tag.onerror = () => reject(new Error(file));
  document.head.append(tag);
});

// Everything is fetched once, and only when somebody has chosen a lamp. After a failure, the next change tries again.
const kept = new Map<string, Promise<unknown>>();
function once<T>(name: string, get: () => Promise<T>): Promise<T> {
  let made = kept.get(name) as Promise<T> | undefined;
  if (!made) {
    made = get();
    kept.set(name, made);
    made.catch(() => kept.delete(name));
  }
  return made;
}
const file = (slug: string) => once(slug, async () => unpack(await read<LiveFile>(`${slug}.json`)));
const engine = () => once('engine', async () => {
  const [sky, emoji] = await Promise.all([read<unknown>('sky.json'), read<Record<string, unknown>>('_emoji.json'), script('engine.js'), script('map.js')]);
  return { engine: (window as unknown as { Sky: Engine }).Sky, sky, emoji };
});

let paper: CanvasRenderingContext2D | null = null;
function measured(text: string, font: string) {
  paper ??= document.createElement('canvas').getContext('2d')!;
  paper.font = `100px "${font}"`;
  return paper.measureText(text);
}
const letters: Pick<Tools, 'width' | 'ink'> = {
  width: (text, font) => measured(text, font).width / 100,
  ink(text, font) {
    const m = measured(text, font);
    return { left: m.actualBoundingBoxLeft / 100, right: m.actualBoundingBoxRight / 100, up: m.actualBoundingBoxAscent / 100, down: m.actualBoundingBoxDescent / 100 };
  },
};

// The chosen lamp. Once something is changed, it is drawn again in the browser; until then, and whenever that fails, it is the picture.
export function LiveLamp({ example, words, second, font, look, changed }: { example: Omit<Example, 'state'>; words: string; second: string; font: string; look: string; changed: boolean }) {
  const [svg, setSvg] = useState('');
  useEffect(() => {
    let old = false;
    const loading = Promise.all([file(example.slug), example.studio === 'name-lamp' ? { engine: null, sky: null, emoji: {} } : engine()]);
    loading.catch(() => {});
    if (!changed) return;
    const timer = setTimeout(async () => {
      try {
        const [lamp, tools] = await loading;
        // The small letters around a map and the second line have fonts of their own.
        const used = new Set([font, 'Lato', ...(lamp.scenes ?? []).map(s => secondFont(lamp, s, second, font))]);
        await Promise.all([...used].map(f => document.fonts.load(`100px "${f}"`, words + second)));
        if (!old) setSvg(drawLive(lamp, look, words, second, font, { ...tools, ...letters }));
      } catch (error) {
        console.warn('The preview could not be drawn:', error);
        if (!old) setSvg('');
      }
    }, 120);
    return () => { old = true; clearTimeout(timer); };
  }, [example, words, second, font, look, changed]);
  // drawLive escapes what the visitor typed.
  return changed && svg ? <span className="live" role="img" aria-label={`${example.title}: ${words} ${second}`.trim()} dangerouslySetInnerHTML={{ __html: svg }} /> : <ExamplePicture example={example} />;
}
