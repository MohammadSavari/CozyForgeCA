import choices from '../../../studios/choices.json';
import list from '../../../studios/examples.json';

// Made-up lamps that show what each design page can do. See studios/README.md.
export interface Example { slug: string; studio: string; occasion: string; title: string; text: string; width: number; height: number; state: unknown }
export const EXAMPLES: Example[] = list;

// Every option of a setting in one picture. Without a studio, it is for more than one design page. The few with "main" are offered to visitors, "for" some kinds of lamps.
export interface Choice { slug: string; studio: string; title: string; text: string; width: number; height: number; main: boolean; for: string[]; labels: string[] }
export const CHOICES: Choice[] = choices.map(({ slug, studio, title, text, width, height, main, for: kinds, cells }) => ({ slug, studio, title, text, width, height, main: main ?? false, for: kinds ?? [studio], labels: cells.map(c => c.label) }));
