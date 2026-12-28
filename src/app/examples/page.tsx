import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { isOwner } from '@/features/access/session';
import { shop } from '@/features/settings/shop';
import { CHOICES, type Choice, type Example } from '@/features/studios/examples';
import { ChoicePicture, StudioIcon } from '@/features/studios/pictures';
import { mixed } from '@/features/studios/choosing';
import { shopExamples } from '@/features/studios/shop-examples';
import { FEEL, FIRST_FONTS, MOMENTS, STUDIOS } from '@/features/studios/studios';
import { Chooser, type Item } from './chooser';

const GROUPS = [{ slug: '', title: 'For every lamp' }, ...STUDIOS];

export const metadata: Metadata = { title: 'Examples' };

// The words and the font on an example, whichever design page made it.
function item({ state, ...e }: Example): Item {
  const v = state as { name?: string; font?: string; values?: { ptitle?: string; pline2?: string; pfont?: string } };
  return { ...e, font: v.values?.pfont ?? v.font ?? '', words: v.values?.ptitle ?? v.name ?? e.title, second: v.values?.pline2 ?? '' };
}
const Charts = ({ choices }: { choices: Choice[] }) => (
  <div>
    {choices.map(c => <figure key={c.slug}><figcaption><h3>{c.title}</h3>{c.text && <p className="muted">{c.text}</p>}</figcaption><a href={`/examples/choice-${c.slug}.webp`}><ChoicePicture choice={c} /></a></figure>)}
  </div>
);

// One easy question at a time. Every option is there too, but closed: see "Few choices first" in studios/README.md.
// Open to everyone, unless the shop has switched it off.
export default async function ExamplesPage({ searchParams }: PageProps<'/examples'>) {
  const s = await shop();
  if (!s.showExamples && !(await isOwner())) notFound();
  const all = (await shopExamples()).map(item);
  const moments = MOMENTS.map(m => ({ ...m, occasions: m.occasions.map(o => ({ ...o, examples: mixed(all.filter(e => e.occasion === o.slug)) })).filter(o => o.examples.length > 0) })).filter(m => m.occasions.length > 0);
  // A link may name who it is for (?for=love) or the occasion (?for=wedding).
  const asked = (await searchParams).for;
  const start = moments.find(m => m.slug === asked || m.occasions.some(o => o.slug === asked)) ?? moments[0];
  const { momentsTitle, occasionsTitle, notSure, examplesPick, examplesMore, pickButton, choicesTitle, choicesText, yourWords, secondWords, fontTitle, asShown, orderTitle, orderText, orderCopy } = s;
  return (
    <section className="gallery">
      <header><h1>{s.examplesTitle}</h1><p className="pre">{s.examplesText}</p></header>
      {start && (
        <Chooser live={s.livePreview} moments={moments} start={start.slug} startOccasion={start.occasions.find(o => o.slug === asked)?.slug ?? ''} first={s.examplesFirst} fonts={FIRST_FONTS} feel={FEEL}
          kinds={STUDIOS.map(({ slug, title, asks }) => ({ slug, title, asks }))} choices={CHOICES.filter(c => c.main).map(c => ({ title: c.title, for: c.for, labels: c.labels }))}
          texts={{ momentsTitle, occasionsTitle, notSure, examplesPick, examplesMore, pickButton, choicesTitle, choicesText, yourWords, secondWords, fontTitle, asShown, orderTitle, orderText, orderCopy }} />
      )}
      <details className="option-charts">
        <summary>{s.choicesMore}</summary>
        {GROUPS.map(group => {
          const choices = CHOICES.filter(c => c.studio === group.slug);
          return choices.length > 0 && (
            <section key={group.slug}>
              <h2 className={group.slug ? 'with-icon' : undefined}>{group.slug && <StudioIcon slug={group.slug} />} {group.title}</h2>
              <Charts choices={choices} />
            </section>
          );
        })}
      </details>
      <p className="muted">Map data © <a href="https://www.openstreetmap.org/copyright" rel="noopener">OpenStreetMap contributors</a> and Natural Earth. The pictures are drawings of the engraving, not photos.</p>
    </section>
  );
}
