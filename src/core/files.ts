import 'server-only';
import { randomBytes } from 'node:crypto';
import { deleteFolder, download, store } from '../../db/storage.mts';

export { deleteFolder, download };

const TYPES = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml', pdf: 'application/pdf' } as const;
export type Kind = keyof typeof TYPES;

// What a file is, by its content rather than by its name.
export function kindOf(file: Uint8Array): Kind | null {
  const head = Buffer.from(file.subarray(0, 1024));
  if (head.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return 'jpg';
  if (head.toString('latin1', 0, 4) === 'RIFF' && head.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  if (head.toString('latin1', 0, 5) === '%PDF-') return 'pdf';
  return /^\uFEFF?\s*(<\?xml|<!--|<!DOCTYPE svg|<svg)/i.test(head.toString('utf8')) && Buffer.from(file).includes('<svg') ? 'svg' : null;
}

export const isPicture = (kind: Kind | null) => kind === 'png' || kind === 'jpg' || kind === 'webp';
export const typeOf = (key: string) => TYPES[key.split('.').pop() as Kind] ?? 'application/octet-stream';

// Saves a file under a name that cannot be guessed and returns that name.
export async function save(folder: string, kind: Kind, file: Uint8Array): Promise<string> {
  const key = `designs/${folder}/${randomBytes(12).toString('hex')}.${kind}`;
  await store(key, file);
  return key;
}
