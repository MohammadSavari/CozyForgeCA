'use client';

import { useState } from 'react';
import type { Example } from '@/features/studios/examples';
import { ExamplePicture } from '@/features/studios/pictures';
import { ActionForm } from '@/ui/action-form';
import { saveTemplates } from './actions';

type Item = Omit<Example, 'studio' | 'occasion' | 'state'>;
interface Group { slug: string; title: string; items: Item[] }

export function TemplatesForm({ groups, hidden }: { groups: Group[]; hidden: string[] }) {
  const [lists, setLists] = useState(groups);
  const [off, setOff] = useState(hidden);
  const [dragged, setDragged] = useState<string | null>(null);

  const move = (group: string, slug: string, to: number) => setLists(all => all.map(g => {
    const item = g.items.find(e => e.slug === slug);
    if (g.slug !== group || !item || to < 0 || to >= g.items.length) return g;
    const items = g.items.filter(e => e !== item);
    items.splice(to, 0, item);
    return { ...g, items };
  }));

  return (
    <ActionForm action={saveTemplates}>
      {off.map(slug => <input key={slug} type="hidden" name="hidden" value={slug} />)}
      {lists.map(g => (
        <section className="card" key={g.slug} aria-label={g.title}>
          <h2>{g.title}</h2>
          <ol className="templates">
            {g.items.map((e, i) => {
              const shown = !off.includes(e.slug);
              return (
                <li key={e.slug} className={[shown ? '' : 'off', dragged === e.slug ? 'dragged' : ''].join(' ').trim() || undefined} draggable
                  onDragStart={event => { event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', e.slug); setDragged(e.slug); }}
                  onDragEnter={() => { if (dragged && dragged !== e.slug && g.items.some(x => x.slug === dragged)) move(g.slug, dragged, i); }}
                  onDragOver={event => { if (g.items.some(x => x.slug === dragged)) event.preventDefault(); }}
                  onDrop={event => event.preventDefault()} onDragEnd={() => setDragged(null)}>
                  <input type="hidden" name="order" value={e.slug} />
                  <span className="stage"><ExamplePicture example={e} small /></span>
                  <strong>{i + 1}. {e.title}</strong>
                  <p className="muted">{e.text}</p>
                  <div className="row">
                    <button className="button" type="button" disabled={i === 0} onClick={() => move(g.slug, e.slug, i - 1)} aria-label={`${e.title}: earlier`}>←</button>
                    <button className="button" type="button" disabled={i === g.items.length - 1} onClick={() => move(g.slug, e.slug, i + 1)} aria-label={`${e.title}: later`}>→</button>
                    <button className="link" type="button" disabled={i === 0} onClick={() => move(g.slug, e.slug, 0)} aria-label={`${e.title}: first`}>First</button>
                  </div>
                  <label className="tick"><input type="checkbox" checked={shown} onChange={() => setOff(all => (shown ? [...all, e.slug] : all.filter(x => x !== e.slug)))} aria-label={`${e.title}: show`} /> <span>Show</span></label>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
      <div className="sticky"><button className="button primary" type="submit">Save the order</button></div>
    </ActionForm>
  );
}
