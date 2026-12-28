import Link from 'next/link';
import { redirect } from 'next/navigation';
import { customerOrder } from '@/features/access/session';
import { shop } from '@/features/settings/shop';
import { EXAMPLES } from '@/features/studios/examples';
import { ExamplePicture } from '@/features/studios/pictures';
import { Icon } from '@/ui/icons';
import { Stand } from '@/ui/lamp';
import { LaserScene } from '@/ui/laser';
import { enter } from './actions';
import { EnterForm } from './enter-form';

const TEASER = ['toronto', 'olivia', 'wedding', 'flight'].flatMap(slug => EXAMPLES.filter(e => e.slug === slug));

export default async function EnterPage({ searchParams }: PageProps<'/'>) {
  // A new link may be for another order, so "?new" always shows this page.
  if ((await searchParams).new === undefined && await customerOrder()) redirect('/design');
  const s = await shop();
  const steps = ([['look', s.trackLook, s.howLook], ['answer', s.trackAnswer, s.howAnswer], ['laser', s.trackMake, s.howMake]] as const)
    .filter(([icon]) => icon !== 'answer' || s.needsApproval);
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
