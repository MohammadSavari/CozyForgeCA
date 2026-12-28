import 'server-only';
import { cache } from 'react';
import { storedSettings } from '../settings/shop';
import { arrange, readArranged } from './arrange';
import { EXAMPLES } from './examples';

// The templates as the owner arranged them, without the hidden ones.
export const shopExamples = cache(async () => {
  const arranged = readArranged((await storedSettings())._examples);
  return arrange(EXAMPLES, arranged).filter(e => !arranged.hidden.includes(e.slug));
});
