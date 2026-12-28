import list from '../../../studios/examples.json';

// Made-up lamps that show what each design page can do. See studios/README.md.
export interface Example { slug: string; studio: string; title: string; text: string; width: number; height: number; state: unknown }
export const EXAMPLES: Example[] = list;
