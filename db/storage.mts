import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { AwsClient } from 'aws4fetch';
import { setting } from './connect.mts';

// Files live in one private Backblaze bucket: "database/" for backups, "designs/" for
// pictures and laser files. With LOCAL_DATA set they are kept in that folder instead.

const BACKUPS = 'database/';
const DAY = 24 * 60 * 60 * 1000;
const KEEP = 30 * DAY;

export const backupName = (now: Date) => `${BACKUPS}${now.toISOString().replaceAll(':', '-')}.gz`;

// When a backup was made, read from its name. Null for any other file.
export function backupTime(name: string): number | null {
  const m = /^database\/(\d{4}-\d\d-\d\dT\d\d)-(\d\d)-(\d\d\.\d{3}Z)\.gz$/.exec(name);
  return m ? Date.parse(`${m[1]}:${m[2]}:${m[3]}`) : null;
}

export const isExpired = (name: string, now: number) => {
  const time = backupTime(name);
  return time !== null && now - time > KEEP;
};

// Names are made by this site, never by a visitor. Checked all the same.
function checked(name: string): string {
  if (!/^(database|designs)(\/[A-Za-z0-9][A-Za-z0-9._-]*)+$/.test(name)) throw new Error('Not a valid file name');
  return name;
}

export const localFolder = () => process.env.LOCAL_DATA?.trim() || null;
const localPath = (folder: string, name: string) => path.join(/* turbopackIgnore: true */ folder, 'files', checked(name));

async function request(target: string, init: RequestInit = {}) {
  const endpoint = new URL(setting('B2_ENDPOINT'));
  if (endpoint.protocol !== 'https:') throw new Error('B2_ENDPOINT must start with https://');
  const client = new AwsClient({
    accessKeyId: setting('B2_KEY_ID'),
    secretAccessKey: setting('B2_APPLICATION_KEY'),
    service: 's3',
    region: endpoint.hostname.split('.')[1],
  });
  const url = `${endpoint.origin}/${setting('B2_BUCKET')}${target}`;
  // Only the signature comes from the client. The bytes go straight to fetch: inside a signed Request, Next.js
  // sends them as a stream without a length, and Backblaze answers 411.
  const send = async () => {
    const { headers } = await client.sign(url, init);
    return fetch(url, { ...init, headers, cache: 'no-store', signal: AbortSignal.timeout(120_000) });
  };
  let response = await send();
  // Backblaze now and then says that it is busy and asks to try again.
  for (let wait = 500; (response.status >= 500 || response.status === 429) && wait <= 4000; wait *= 2) {
    await new Promise(r => setTimeout(r, wait));
    response = await send();
  }
  if (!response.ok) throw new Error(`Backblaze answered ${response.status} to ${init.method ?? 'GET'}`);
  return response;
}

export async function download(name: string): Promise<Buffer> {
  const folder = localFolder();
  if (folder) return readFile(localPath(folder, name));
  return Buffer.from(await (await request(`/${checked(name)}`)).arrayBuffer());
}

export async function store(name: string, file: Uint8Array) {
  const folder = localFolder();
  if (folder) {
    const target = localPath(folder, name);
    await mkdir(path.dirname(target), { recursive: true });
    return writeFile(target, file);
  }
  await request(`/${checked(name)}`, { method: 'PUT', body: new Uint8Array(file) });
}

// Saves a backup and reads it back, to be sure it arrived whole.
export async function upload(name: string, file: Buffer) {
  await store(name, file);
  if (!file.equals(await download(name))) throw new Error('The saved backup differs from the original');
}

// Backblaze keeps old versions of a file, so list and delete exact versions.
async function versions(prefix: string) {
  const found: { name: string; id: string }[] = [];
  let marker = '';
  do {
    const xml = await (await request(`?versions&prefix=${encodeURIComponent(prefix)}${marker}`)).text();
    for (const [, v = ''] of xml.matchAll(/<(?:Version|DeleteMarker)>(.*?)<\/(?:Version|DeleteMarker)>/gs)) {
      found.push({ name: /<Key>(.*?)<\/Key>/.exec(v)?.[1] ?? '', id: /<VersionId>(.*?)<\/VersionId>/.exec(v)?.[1] ?? '' });
    }
    const key = /<NextKeyMarker>(.*?)<\/NextKeyMarker>/.exec(xml)?.[1];
    const id = /<NextVersionIdMarker>(.*?)<\/NextVersionIdMarker>/.exec(xml)?.[1];
    marker = /<IsTruncated>true</.test(xml) && key
      ? `&key-marker=${encodeURIComponent(key)}&version-id-marker=${encodeURIComponent(id ?? '')}` : '';
  } while (marker);
  return found;
}

const remove = (v: { name: string; id: string }) =>
  request(`/${checked(v.name)}?versionId=${encodeURIComponent(v.id)}`, { method: 'DELETE' });

// Deletes a folder such as "designs/12/" with everything in it.
export async function deleteFolder(prefix: string) {
  if (!/^designs\/[a-z0-9-]+\/$/.test(prefix)) throw new Error('Not a folder that may be deleted');
  const folder = localFolder();
  if (folder) return rm(path.join(/* turbopackIgnore: true */ folder, 'files', prefix), { recursive: true, force: true });
  for (const v of await versions(prefix)) if (v.id) await remove(v);
}

export async function listBackups(): Promise<string[]> {
  const folder = localFolder();
  const names = folder
    ? (await readdir(path.join(/* turbopackIgnore: true */ folder, 'files', BACKUPS)).catch(() => [])).map(n => BACKUPS + n)
    : (await versions(BACKUPS)).map(v => v.name);
  return [...new Set(names)].filter(name => backupTime(name) !== null).sort();
}

export async function deleteExpired(now: number): Promise<number> {
  if (localFolder()) return 0;
  const expired = (await versions(BACKUPS)).filter(v => v.id && isExpired(v.name, now));
  for (const v of expired) await remove(v);
  return expired.length;
}
