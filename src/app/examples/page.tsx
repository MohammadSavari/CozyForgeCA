import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ExamplePicture } from '@/components/example';
import { StudioIcon } from '@/components/graphics';
import { Stand } from '@/components/lamp';
import { EXAMPLES } from '@/lib/examples';
import { isOwner, shop } from '@/lib/session';
import { STUDIOS } from '../../../studios/index';

export const metadata: Metadata = { title: 'Examples' };

// Open to everyone, unless the shop has switched it off.
export default async function ExamplesPage() {
  const s = await shop();
  if (!s.showExamples && !(await isOwner())) notFound();
  return (
    <section className="night gallery">
      <header><h1>{s.examplesTitle}</h1><p className="pre">{s.examplesText}</p></header>
      {STUDIOS.map(studio => {
        const examples = EXAMPLES.filter(e => e.studio === studio.slug);
        return examples.length > 0 && (
          <section key={studio.slug}>
            <h2 className="with-icon"><StudioIcon slug={studio.slug} /> {studio.title}</h2>
            <ul>
              {examples.map(e => <li key={e.slug}><figure><div className="lamp-body"><ExamplePicture example={e} /><Stand /></div></figure><div><h3>{e.title}</h3><p className="muted">{e.text}</p></div></li>)}
            </ul>
          </section>
        );
      })}
      <p className="row"><Link className="button primary" href="/">{s.enterButton}</Link></p>
      <p className="muted">Map data © <a href="https://www.openstreetmap.org/copyright" rel="noopener">OpenStreetMap contributors</a> and Natural Earth. The pictures are drawings of the engraving, not photos.</p>
    </section>
  );
}
