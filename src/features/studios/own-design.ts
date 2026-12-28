// The design a visitor made, kept in this browser tab between trying and ordering. For client components.
const KEY = 'own-design';
export interface OwnDesign { studio: string; state: unknown }

export function readOwnDesign(studio: string): OwnDesign | null {
  try {
    const d = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as OwnDesign | null;
    return d?.studio === studio && d.state ? d : null;
  } catch {
    return null;
  }
}
export function keepOwnDesign(d: OwnDesign | null) {
  try {
    if (d) sessionStorage.setItem(KEY, JSON.stringify(d));
    else sessionStorage.removeItem(KEY);
  } catch { /* a browser that keeps nothing: the design is only lost */ }
}
