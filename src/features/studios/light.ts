// The colour of the light in a picture of a lamp. No Next.js and no database here, so it can be tested.
//
// A picture is made once, in one colour of light. It is given today's colour when it is shown,
// so a change in the settings reaches every lamp, also those that were made before.

export interface Light { glow: string; back: string } // the light, and the dark behind the lamp

// What pictures were made with before their light was kept with them, and the examples still are.
export const FIRST: Light = { glow: '#ffcf94', back: '#14110d' };
const OLD_STARTS = [FIRST.glow, '#8fd3ff'];

interface Kept { glow?: string; back?: string; ownGlow?: boolean }

// The light a design's picture was made with. Nothing for an upload, which is shown as it is.
export function madeWith(state: unknown): Light | null {
  const kept = state as Kept | null;
  return kept?.glow ? { glow: kept.glow, back: kept.back ?? FIRST.back } : null;
}

// The light to show: the one chosen for this design, or else the one in the settings.
export function glowOf(state: unknown, usual: string): string {
  const kept = state as Kept | null;
  return kept?.glow && (kept.ownGlow ?? !OLD_STARTS.includes(kept.glow)) ? kept.glow : usual;
}

type Rgb = [number, number, number];
const rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
const bright = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
// The engraving itself is nearly white, tinted by the light: see picture() in python/laser.py.
const engraved = (c: Rgb) => c.map(x => 0.55 * x + 0.45 * 255) as Rgb;

// Changes RGBA pixels from one light to another. Every pixel lies between the dark, the light
// and the engraving, so its brightness says where, and the same place is taken in the new colours.
export function relight(pixels: Uint8Array, from: Light, to: Light): boolean {
  const dark = rgb(from.back), lit = rgb(from.glow);
  const [low, mid, high] = [dark, lit, engraved(lit)].map(c => bright(...c)) as Rgb;
  if (low >= mid) return false; // a light background: there is no glow to change
  const newDark = rgb(to.back), newLit = rgb(to.glow), newEngraved = engraved(newLit);
  const table = new Uint8Array(256 * 8 * 3);
  for (let i = 0; i < 256 * 8; i++) {
    const at = i / 8;
    const [a, b, part] = at < mid ? [newDark, newLit, (at - low) / (mid - low)] : [newLit, newEngraved, high > mid ? (at - mid) / (high - mid) : 1];
    const share = Math.max(0, Math.min(1, part));
    for (let c = 0; c < 3; c++) table[i * 3 + c] = Math.round(a[c]! + (b[c]! - a[c]!) * share);
  }
  for (let i = 0; i < pixels.length; i += 4) {
    const k = Math.min(2047, Math.round(bright(pixels[i]!, pixels[i + 1]!, pixels[i + 2]!) * 8)) * 3;
    pixels[i] = table[k]!;
    pixels[i + 1] = table[k + 1]!;
    pixels[i + 2] = table[k + 2]!;
  }
  return true;
}
