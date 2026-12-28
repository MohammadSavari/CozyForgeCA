import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from 'node:crypto';

// Hashes, and encryption for what the owner must be able to read again.

// The label keeps hashes made for one purpose from being accepted for another.
export const hash = (secret: string, label: string, value: string) =>
  createHmac('sha256', secret).update(`${label}:${value}`).digest();

const sealKey = (secret: string, label: string) => Buffer.from(hkdfSync('sha256', secret, '', `seal:${label}`, 32));

export function seal(secret: string, label: string, value: string): Buffer {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', sealKey(secret, label), iv);
  const body = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]);
}

// Null when AUTH_SECRET has changed since.
export function unseal(secret: string, label: string, sealed: Uint8Array): string | null {
  try {
    const data = Buffer.from(sealed);
    const decipher = createDecipheriv('aes-256-gcm', sealKey(secret, label), data.subarray(0, 12), { authTagLength: 16 });
    decipher.setAuthTag(data.subarray(12, 28));
    return Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}
