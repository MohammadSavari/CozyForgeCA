import 'server-only';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { save } from '../../core/files.ts';
import { job, JobProblem } from './python.ts';

// Makes the picture and the laser files of a design, stores them, and returns their names.
export async function makeLaserFiles(orderId: string, input: { svg: string; glow: string; back: string; mirrored: boolean }) {
  const folder = await mkdtemp(path.join(tmpdir(), 'design-'));
  try {
    await job('laser', { ...input, folder });
    const [preview, svg, pdf] = await Promise.all(['preview.png', 'design.svg', 'design.pdf'].map(f => readFile(path.join(/* turbopackIgnore: true */ folder, f)))) as [Buffer, Buffer, Buffer];
    try {
      const [previewKey, svgKey, pdfKey] = await Promise.all([save(orderId, 'png', preview), save(orderId, 'svg', svg), save(orderId, 'pdf', pdf)]);
      return { previewKey, svgKey, pdfKey };
    } catch (error) {
      console.error('The files were not stored:', error instanceof Error ? error.message : error);
      throw new JobProblem('The laser files were made but could not be stored. Check the B2_ variables and the Backblaze key.', 502);
    }
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}
