// Draws the pictures of examples.json as a customer would see them: the engraving glowing in the dark.
//
//   npm run examples               only the ones without a picture
//   npm run examples -- paris      the ones named
//
// Needs Chrome (or CHROME=<path>), Python and Inkscape as for the site, and the internet for streets that were not fetched before.
import { existsSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { FIRST } from '../src/features/studios/light.ts';
import { close, drawn, each, json, python, root } from './draw.mts';

interface Example { slug: string; studio: string; width: number; height: number; state: unknown }

const examples = await json('studios/examples.json') as Example[];
const file = (name: string) => path.join(root, 'studios', 'examples', `${name}.webp`);
const asked = process.argv.slice(2);
for (const slug of asked) if (!examples.some(e => e.slug === slug)) throw new Error(`examples.json has no "${slug}"`);

let failed = 0;
try {
  failed = await each(examples.filter(e => (asked.length ? asked.includes(e.slug) : !existsSync(file(e.slug)))), async (tab, example) => {
    const [design] = await drawn(tab, example.studio, [example.state]);
    const folder = await mkdtemp(path.join(tmpdir(), 'example-'));
    try {
      // The same job as for an order, so an example that the laser could not make fails here.
      const { problem } = JSON.parse(await python('laser', JSON.stringify({ svg: design!.svg, folder, ...FIRST, mirrored: false })));
      if (problem) throw new Error(problem);
      const picture = sharp(path.join(folder, 'preview.png'));
      const { width, height } = await picture.clone().resize(900, 900, { fit: 'inside' }).webp({ quality: 86, effort: 6 }).toFile(file(example.slug));
      await picture.clone().resize(320, 320, { fit: 'inside' }).webp({ quality: 82, effort: 6 }).toFile(file(`${example.slug}-small`));
      Object.assign(example, { width, height });
    } finally {
      await rm(folder, { recursive: true, force: true });
    }
    return `${example.width} x ${example.height}${design!.warning && `. ${design!.warning}`}`;
  });
  await writeFile(path.join(root, 'studios', 'examples.json'), `[\n${examples.map(e => '  ' + JSON.stringify(e)).join(',\n')}\n]\n`);
} finally {
  await close();
}
process.exit(failed ? 1 : 0);
