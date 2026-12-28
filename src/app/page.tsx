import Link from 'next/link';
import { redirect } from 'next/navigation';
import { customerOrder } from '@/features/access/session';
import { shop } from '@/features/settings/shop';
import { ExamplePicture } from '@/features/studios/pictures';
import { shopExamples } from '@/features/studios/shop-examples';
import { STUDIOS } from '@/features/studios/studios';
import { Icon } from '@/ui/icons';
import { Stand } from '@/ui/lamp';
import { LaserScene } from '@/ui/laser';
import { enter } from './actions';
import { EnterForm } from './enter-form';

// One lamp of each kind, so that the first choice is only between kinds.
async function teaser() {
  const all = await shopExamples();
  return STUDIOS.flatMap(kind => all.filter(e => e.studio === kind.slug).slice(0, 1).map(example => ({ kind, example }))).slice(0, 4);
}

export default async function EnterPage({ searchParams }: PageProps<'/'>) {
  // A new link may be for another order, so "?new" always shows this page.
  if ((await searchParams).new === undefined && await customerOrder()) redirect('/design');
  const s = await shop();
  const shelf = s.showExamples ? await teaser() : [];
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
    {shelf.length > 0 && (
      <section className="night teaser">
        <h2>{s.examplesTitle}</h2>
        <div className="shelf">{shelf.map(({ kind, example }) => <Link key={kind.slug} href={`/examples#${kind.slug}`}><span className="lamp-body"><ExamplePicture example={example} /><Stand /></span><strong>{kind.title}</strong></Link>)}</div>
        <Link className="button" href="/examples">{s.examplesLink}</Link>
      </section>
    )}
    </>
  );
}
