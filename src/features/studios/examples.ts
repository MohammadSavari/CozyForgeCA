import choices from '../../../studios/choices.json';
import list from '../../../studios/examples.json';

// Made-up lamps that show what each design page can do. See studios/README.md.
export interface Example { slug: string; studio: string; title: string; text: string; width: number; height: number; state: unknown }
export const EXAMPLES: Example[] = list;

// Every option of a setting in one picture. Without a studio, it is for more than one design page. The few with "main" are offered first.
export interface Choice { slug: string; studio: string; title: string; text: string; width: number; height: number; main: boolean; labels: string[] }
export const CHOICES: Choice[] = choices.map(({ slug, studio, title, text, width, height, main, cells }) => ({ slug, studio, title, text, width, height, main: main ?? false, labels: cells.map(c => c.label) }));
