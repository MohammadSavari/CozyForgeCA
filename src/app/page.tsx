import { redirect } from 'next/navigation';
import { EnterForm } from '@/components/enter-form';
import { customerOrder, shop } from '@/lib/session';
import { enter } from './actions';

export default async function EnterPage({ searchParams }: PageProps<'/'>) {
  // A new link may be for another order, so "?new" always shows this page.
  if ((await searchParams).new === undefined && await customerOrder()) redirect('/design');
  const s = await shop();
  return (
    <section className="card">
      <h1>{s.enterTitle}</h1>
      <EnterForm action={enter} label={s.enterText} button={s.enterButton} />
    </section>
  );
}
