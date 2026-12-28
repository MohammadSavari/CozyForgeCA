import Link from 'next/link';
import { redirect } from 'next/navigation';
import { EnterForm } from '@/components/enter-form';
import { ExamplePicture } from '@/components/example';
import { Icon } from '@/components/graphics';
import { Stand } from '@/components/lamp';
import { LaserScene } from '@/components/laser';
import { EXAMPLES } from '@/lib/examples';
import { customerOrder, shop } from '@/lib/session';
import { enter } from './actions';

const TEASER = ['paris', 'olivia', 'wedding', 'flight'].flatMap(slug => EXAMPLES.filter(e => e.slug === slug));

export default async function EnterPage({ searchParams }: PageProps<'/'>) {
  // A new link may be for another order, so "?new" always shows this page.
  if ((await searchParams).new === undefined && await customerOrder()) redirect('/design');
  const s = await shop();
  const steps = [['look', s.trackLook, s.howLook], ['answer', s.trackAnswer, s.howAnswer], ['laser', s.trackMake, s.howMake]] as const;
  return (
    <>
    <section className="night welcome">
      <LaserScene />
      <div className="stack">
        <h1>{s.enterTitle}</h1>
        <EnterForm action={enter} label={s.enterText} button={s.enterButton} />
      </div>
    </section>
    <section className="how">
      <h2>{s.howTitle}</h2>
      <ol>{steps.map(([icon, title, text]) => <li key={icon}><Icon name={icon} size={56} /><h3>{title}</h3><p>{text}</p></li>)}</ol>
    </section>
    {s.showExamples && (
      <section className="night teaser">
        <h2>{s.examplesTitle}</h2>
        <div className="shelf">{TEASER.map(e => <Link key={e.slug} href="/examples" className="lamp-body"><ExamplePicture example={e} /><Stand /></Link>)}</div>
        <Link className="button" href="/examples">{s.examplesLink}</Link>
      </section>
    )}
    </>
  );
}
