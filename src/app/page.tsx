import Link from 'next/link';
import { redirect } from 'next/navigation';
import { EnterForm } from '@/components/enter-form';
import { ExamplePicture } from '@/components/example';
import { LaserScene } from '@/components/laser';
import { EXAMPLES } from '@/lib/examples';
import { customerOrder, shop } from '@/lib/session';
import { enter } from './actions';

const TEASER = ['paris', 'olivia', 'wedding', 'flight'].flatMap(slug => EXAMPLES.filter(e => e.slug === slug));

export default async function EnterPage({ searchParams }: PageProps<'/'>) {
  // A new link may be for another order, so "?new" always shows this page.
  if ((await searchParams).new === undefined && await customerOrder()) redirect('/design');
  const s = await shop();
  return (
    <section className="night welcome">
      <LaserScene />
      <div className="stack">
        <h1>{s.enterTitle}</h1>
        <EnterForm action={enter} label={s.enterText} button={s.enterButton} />
      </div>
      {s.showExamples && (
        <Link className="teaser" href="/examples">
          <span className="teaser-row">{TEASER.map(e => <ExamplePicture key={e.slug} example={e} small />)}</span>
          <span className="button">{s.examplesLink}</span>
        </Link>
      )}
    </section>
  );
}
