import choices from '../../../studios/choices.json';
import list from '../../../studios/examples.json';

// Made-up lamps that show what each design page can do. See studios/README.md.
export interface Example { slug: string; studio: string; title: string; text: string; width: number; height: number; state: unknown }
export const EXAMPLES: Example[] = list;

// Every option of a setting in one picture. Without a studio, it is for more than one design page.
export interface Choice { slug: string; studio: string; title: string; text: string; width: number; height: number; labels: string[] }
export const CHOICES: Choice[] = choices.map(({ slug, studio, title, text, width, height, cells }) => ({ slug, studio, title, text, width, height, labels: cells.map(c => c.label) }));
