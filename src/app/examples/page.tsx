import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { isOwner } from '@/features/access/session';
import { shop } from '@/features/settings/shop';
import { CHOICES } from '@/features/studios/examples';
import { ChoicePicture, ExamplePicture, StudioIcon } from '@/features/studios/pictures';
import { shopExamples } from '@/features/studios/shop-examples';
import { STUDIOS } from '@/features/studios/studios';
import { Stand } from '@/ui/lamp';

const GROUPS = [{ slug: '', title: 'For every lamp' }, ...STUDIOS];

export const metadata: Metadata = { title: 'Examples' };

// Open to everyone, unless the shop has switched it off.
export default async function ExamplesPage() {
  const s = await shop();
  if (!s.showExamples && !(await isOwner())) notFound();
  const all = await shopExamples();
  return (
    <section className="night gallery">
      <header><h1>{s.examplesTitle}</h1><p className="pre">{s.examplesText}</p><p><a href="#choices">{s.choicesTitle}</a></p></header>
      {STUDIOS.map(studio => {
        const examples = all.filter(e => e.studio === studio.slug);
        return examples.length > 0 && (
          <section key={studio.slug}>
            <h2 className="with-icon"><StudioIcon slug={studio.slug} /> {studio.title}</h2>
            <ul>
              {examples.map(e => <li key={e.slug}><figure><div className="lamp-body"><ExamplePicture example={e} /><Stand /></div></figure><div><h3>{e.title}</h3><p className="muted">{e.text}</p></div></li>)}
            </ul>
          </section>
        );
      })}
      <section id="choices" className="option-charts">
        <h2>{s.choicesTitle}</h2>
        {GROUPS.map(group => {
          const choices = CHOICES.filter(c => c.studio === group.slug);
          return choices.length > 0 && (
            <section key={group.slug}>
              <h3 className={group.slug ? 'with-icon' : undefined}>{group.slug && <StudioIcon slug={group.slug} />} {group.title}</h3>
              <div>
                {choices.map(c => <figure key={c.slug}><figcaption><h4>{c.title}</h4>{c.text && <p className="muted">{c.text}</p>}</figcaption><a href={`/examples/choice-${c.slug}.webp`}><ChoicePicture choice={c} /></a></figure>)}
              </div>
            </section>
          );
        })}
      </section>
      <p className="row"><Link className="button primary" href="/">{s.enterButton}</Link></p>
      <p className="muted">Map data © <a href="https://www.openstreetmap.org/copyright" rel="noopener">OpenStreetMap contributors</a> and Natural Earth. The pictures are drawings of the engraving, not photos.</p>
    </section>
  );
}
