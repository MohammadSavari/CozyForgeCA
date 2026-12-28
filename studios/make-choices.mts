// Draws the pictures of choices.json: every option of a setting, side by side, as the design pages draw it.
//
//   npm run choices               all of them
//   npm run choices -- fonts      only the ones named
//
// Needs Chrome (or CHROME=<path>), Python as for the site, and the internet for streets that were not fetched before.
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { FIRST } from '../src/features/studios/light.ts';
import { close, drawn, each, json, root, WIDTH, type Tab } from './draw.mts';

type Values = Record<string, unknown>;
interface Chart { slug: string; studio: string; title: string; text: string; columns: number; width: number; height: number; example?: string; base?: Values; cells: { label: string; values: Values }[] }
interface Example { slug: string; studio: string; state: { values?: Values; pinEmo?: string[] } & Values }

const charts = await json('studios/choices.json') as Chart[], examples = await json('studios/examples.json') as Example[];
const asked = process.argv.slice(2);
for (const slug of asked) if (!charts.some(c => c.slug === slug)) throw new Error(`choices.json has no "${slug}"`);

/* ---------- the pictures ---------- */
async function drawings(tab: Tab, chart: Chart): Promise<string[]> {
  const example = examples.find(e => e.slug === chart.example);
  if (!example) throw new Error(`${chart.slug}: there is no example "${chart.example}"`);
  const states = chart.cells.map(cell => {
    const values = { ...chart.base, ...cell.values };
    const state = example.state.values ? { ...example.state, values: { ...example.state.values, ...values } } : { ...example.state, ...values };
    if (values.mpin === 'emoji') state.pinEmo = ['🌸', '🌸'];
    return state;
  });
  return (await drawn(tab, example.studio, states)).map(d => d.shown);
}

async function picture(tab: Tab, chart: Chart) {
  const words = !chart.example;
  const cells = words ? chart.cells.map(c => String(c.values.font)) : await drawings(tab, chart);
  await tab.go('/sheet');
  const height = await tab.run(async ({ chart, cells, words, light }) => {
    const style = document.createElement('style');
    style.textContent = `
      * { box-sizing: border-box; margin: 0; }
      body { display: grid; grid-template-columns: repeat(${chart.columns * 2}, 1fr); gap: 0 28px; padding: 32px 28px 0; background: ${light.back}; color: color-mix(in srgb, ${light.glow} 55%, white); }
      figure { display: grid; grid-column: span 2; grid-row: span 2; grid-template-rows: subgrid; align-items: end; min-width: 0; }
      figcaption { align-self: start; margin: 14px 0 36px; font: 34px/1.2 Lato; text-align: center; text-wrap: balance; }
      .art { position: relative; }
      .art svg { display: block; width: 100%; height: auto; }
      .art > :nth-child(-n+2) { position: absolute; inset: 0; color: ${light.glow}; }
      .art > :nth-child(1) { filter: blur(9px); opacity: 0.3; }
      .art > :nth-child(2) { filter: blur(2.5px); opacity: 0.35; }
      .art > :nth-child(3) { position: relative; }
      .word { font-size: 78px; line-height: 1.3; text-align: center; white-space: nowrap; }
      .words figcaption { margin: 0 0 40px; font-size: 28px; color: ${light.glow}; opacity: 0.8; }`;
    document.head.append(style);
    document.body.classList.toggle('words', words);
    for (const [i, cell] of cells.entries()) {
      const figure = document.createElement('figure'), art = document.createElement('div'), name = document.createElement('figcaption');
      art.className = 'art';
      for (let layer = 0; layer < 3; layer++) {
        const one = document.createElement('div');
        if (words) { one.className = 'word'; one.style.fontFamily = `"${cell}"`; one.textContent = 'Nora & James'; }
        else {
          one.innerHTML = cell;
          const svg = one.querySelector('svg')!;
          for (const e of svg.querySelectorAll('.handle')) e.remove();
          for (const e of svg.querySelectorAll('[stroke="#8a93a8"], [stroke="#ff0000"]')) { e.setAttribute('stroke', 'currentColor'); e.setAttribute('stroke-opacity', '0.35'); }
          // The dark sheet hides the glow under it. The sheet of a rectangular lamp gets an edge instead.
          const sheet = svg.querySelector(':scope > [fill="#14110d"]');
          sheet?.setAttribute('fill', 'none');
          if (sheet?.localName === 'rect' && sheet.getAttribute('height') !== sheet.getAttribute('width')) for (const [k, v] of Object.entries({ stroke: 'currentColor', 'stroke-opacity': '0.35', 'stroke-width': '0.8' })) sheet.setAttribute(k, v);
        }
        art.append(one);
      }
      name.textContent = chart.cells[i]!.label;
      const left = cells.length % chart.columns; // a last row that is not full is in the middle
      if (left && i === cells.length - left) figure.style.gridColumn = `${chart.columns - left + 1} / span 2`;
      figure.append(art, name);
      document.body.append(figure);
    }
    await Promise.all([...document.fonts].map(f => f.load()));
    await document.fonts.ready;
    if (words) for (const e of document.querySelectorAll<HTMLElement>('.word')) if (e.scrollWidth > e.clientWidth) throw new Error(`${e.style.fontFamily} is too wide`);
    return Math.ceil(document.body.getBoundingClientRect().height);
  }, { chart, cells, words, light: FIRST });
  const { data } = await tab.call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: WIDTH, height, scale: 1 } });
  await sharp(Buffer.from(data, 'base64')).webp({ quality: 88, effort: 6 }).toFile(path.join(root, 'studios', 'choices', `${chart.slug}.webp`));
  Object.assign(chart, { width: WIDTH, height });
}

let failed = 0;
try {
  failed = await each(charts.filter(c => !asked.length || asked.includes(c.slug)), async (tab, chart) => {
    await picture(tab, chart);
    return `${chart.width} x ${chart.height}`;
  });
  await writeFile(path.join(root, 'studios', 'choices.json'), `[\n${charts.map(c => '  ' + JSON.stringify(c)).join(',\n')}\n]\n`);
} finally {
  await close();
}
process.exit(failed ? 1 : 0);
