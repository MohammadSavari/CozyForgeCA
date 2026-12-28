import { randomInt } from 'node:crypto';
import { hash } from '../../core/secrets.ts';

// The code that opens one order for its customer.

const LETTERS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // without 0, O, 1 and I

export function newCode(): string {
  const all = Array.from({ length: 10 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
  return `${all.slice(0, 5)}-${all.slice(5)}`;
}

// However it was typed or pasted. Null if it cannot be a code.
export function readCode(value: string): string | null {
  const letters = value.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return letters.length === 10 ? `${letters.slice(0, 5)}-${letters.slice(5)}` : null;
}

export const codeHash = (secret: string, code: string) => hash(secret, 'code', code);
