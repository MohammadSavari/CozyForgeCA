import 'server-only';
import { cache } from 'react';
import { db } from '../../core/db.ts';
import { resolve } from './settings.ts';
import { readOpen, shopSettings } from './store.ts';

// The shop's own settings, read once per request, however many parts of a page ask for them.
export const storedSettings = cache(() => shopSettings(db()));
export const shop = cache(async () => resolve(await storedSettings()));
export const isOpen = async (what: string) => readOpen(await storedSettings()).includes(what);
