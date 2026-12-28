import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { isOwner } from '@/features/access/session';
import { shop } from '@/features/settings/shop';
import { CHOICES, type Choice, type Example } from '@/features/studios/examples';
import { ChoicePicture, ExamplePicture, StudioIcon } from '@/features/studios/pictures';
import { shopExamples } from '@/features/studios/shop-examples';
import { STUDIOS } from '@/features/studios/studios';
import { Stand } from '@/ui/lamp';

const GROUPS = [{ slug: '', title: 'For every lamp' }, ...STUDIOS];

export const metadata: Metadata = { title: 'Examples' };

const Lamps = ({ examples, pick }: { examples: Example[]; pick?: string }) => (
  <ul>
    {examples.map((e, i) => (
      <li key={e.slug}>
        <figure><div className="lamp-body"><ExamplePicture example={e} /><Stand /></div></figure>
        <div><h3>{e.title}</h3>{i === 0 && pick && <p><span className="badge">{pick}</span></p>}<p className="muted">{e.text}</p></div>
      </li>
    ))}
  </ul>
);
const Charts = ({ choices }: { choices: Choice[] }) => (
  <div>
    {choices.map(c => <figure key={c.slug}><figcaption><h4>{c.title}</h4>{c.text && <p className="muted">{c.text}</p>}</figcaption><a href={`/examples/choice-${c.slug}.webp`}><ChoicePicture choice={c} /></a></figure>)}
  </div>
);

// A few lamps to start from, then a few optional choices. Everything else is there, but closed: see "Few choices first" in studios/README.md.
// Open to everyone, unless the shop has switched it off.
export default async function ExamplesPage() {
  const s = await shop();
  if (!s.showExamples && !(await isOwner())) notFound();
  const all = await shopExamples();
  const kinds = STUDIOS.map(studio => ({ ...studio, examples: all.filter(e => e.studio === studio.slug) })).filter(k => k.examples.length > 0);
  return (
    <section className="night gallery">
      <header><h1>{s.examplesTitle}</h1><p className="pre">{s.examplesText}</p></header>
      {kinds.length > 1 && <nav className="kinds" aria-label={s.examplesTitle}>{kinds.map(k => <a key={k.slug} className="button" href={`#${k.slug}`}><StudioIcon slug={k.slug} /> {k.title}</a>)}</nav>}
      {kinds.map(k => (
        <section key={k.slug} id={k.slug}>
          <h2 className="with-icon"><StudioIcon slug={k.slug} /> {k.title}</h2>
          <Lamps examples={k.examples.slice(0, s.examplesFirst)} pick={s.examplesPick} />
          {k.examples.length > s.examplesFirst && <details><summary>{s.examplesMore}</summary><Lamps examples={k.examples.slice(s.examplesFirst)} /></details>}
        </section>
      ))}
      <section id="choices" className="option-charts">
        <h2>{s.choicesTitle}</h2>
        <p className="pre">{s.choicesText}</p>
        <Charts choices={CHOICES.filter(c => c.main)} />
        <details>
          <summary>{s.choicesMore}</summary>
          {GROUPS.map(group => {
            const choices = CHOICES.filter(c => !c.main && c.studio === group.slug);
            return choices.length > 0 && (
              <section key={group.slug}>
                <h3 className={group.slug ? 'with-icon' : undefined}>{group.slug && <StudioIcon slug={group.slug} />} {group.title}</h3>
                <Charts choices={choices} />
              </section>
            );
          })}
        </details>
      </section>
      <p className="row"><Link className="button primary" href="/">{s.enterButton}</Link></p>
      <p className="muted">Map data © <a href="https://www.openstreetmap.org/copyright" rel="noopener">OpenStreetMap contributors</a> and Natural Earth. The pictures are drawings of the engraving, not photos.</p>
    </section>
  );
}
