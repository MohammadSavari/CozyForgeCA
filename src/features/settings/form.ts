import { UNITS, type Unit } from './duration.ts';
import type { Changes, Group } from './field-types.ts';
import { fieldOf, KEYS } from './fields.ts';
import { check } from './settings.ts';

// Reads a submitted settings form. A setting is named "key"; "use:key" lists those that are
// set here, and all others go back to the default.
export function readForm(form: FormData, level: 'shop' | 'product' | 'order', groups?: Group[]):
  { changes: Changes; problems: string[]; warnings: string[] } {
  const changes: Changes = {};
  const problems: string[] = [];
  const warnings: string[] = [];
  const own = new Set(form.getAll('own'));
  for (const key of KEYS) {
    const f = fieldOf(key);
    if (groups && !groups.includes(f.group)) continue;
    if ((level !== 'shop' && f.shopOnly) || !own.has(key)) continue;
    const raw = form.get(key);
    const text = typeof raw === 'string' ? raw : '';
    let value: unknown = text;
    if (f.type === 'switch') value = text === 'on';
    if (f.type === 'number') value = text.trim() === '' ? NaN : Number(text);
    if (f.type === 'duration') {
      const unit = String(form.get(`${key}:unit`));
      // Half an hour or a day and a half is fine, as long as it comes to whole minutes.
      value = text.trim() === '' || !Object.hasOwn(UNITS, unit) ? NaN : Math.round(Number(text) * UNITS[unit as Unit] * 1000) / 1000;
    }
    if (f.type === 'lines') value = text.split('\n');
    const result = check(key, value);
    if ('problem' in result) {
      problems.push(result.problem);
      continue;
    }
    changes[key] = result.value;
    if ('needs' in f) {
      const missing = f.needs?.filter(n => !String(result.value).includes(n)) ?? [];
      if (missing.length) warnings.push(`"${f.label}" does not contain ${missing.join(' and ')}, so customers may not know the deadline, the code or the automatic approval.`);
    }
  }
  return { changes, problems, warnings };
}
