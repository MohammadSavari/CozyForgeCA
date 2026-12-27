'use client';

import { saveSettings } from '@/app/admin/actions';
import { durationText, fieldOf, GROUPS, KEYS, split, type AnyField, type Changes, type Group, type Key, type Settings, type Value } from '@/lib/settings';
import { useState } from 'react';
import { ActionForm } from './action-form';

function show(f: AnyField, value: Value): string {
  if (f.type === 'duration') return durationText(value as number);
  if (f.type === 'choice') return f.options[value as string] ?? '';
  if (f.type === 'switch') return value ? 'on' : 'off';
  if (Array.isArray(value)) return value.join('\n') || '(none)';
  return String(value) || '(empty)';
}

function Input({ name, f, value, label }: { name: string; f: AnyField; value: Value; label: string }) {
  const common = { name, 'aria-label': label };
  switch (f.type) {
    case 'duration': {
      const { amount, unit } = split(value as number);
      return (
        <div className="row">
          <input {...common} type="number" min="0" step="any" defaultValue={amount} />
          <select name={`${name}:unit`} defaultValue={unit} aria-label={`${label}: unit`}><option>minutes</option><option>hours</option><option>days</option></select>
        </div>
      );
    }
    case 'number': return <div className="row"><input {...common} type="number" min={f.min} max={f.max} defaultValue={value as number} /></div>;
    case 'choice': return <select {...common} defaultValue={value as string}>{Object.entries(f.options).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>;
    case 'switch': return <select {...common} defaultValue={value ? 'on' : 'off'}><option value="on">on</option><option value="off">off</option></select>;
    case 'color': return <input {...common} type="color" defaultValue={value as string} />;
    case 'time': return <div className="row"><input {...common} type="time" defaultValue={value as string} /></div>;
    case 'lines': return <textarea {...common} defaultValue={(value as string[]).join('\n')} />;
    case 'long': return <textarea {...common} defaultValue={value as string} rows={Math.min(14, String(value).split('\n').length + 2)} />;
    default: return <input {...common} type="text" maxLength={'max' in f ? f.max : 60} defaultValue={value as string} />;
  }
}

function Setting({ k, own, fallback, from }: { k: Key; own: Value | undefined; fallback: Value; from: string }) {
  const f = fieldOf(k);
  const [mine, setMine] = useState(own !== undefined);
  return (
    <div className="setting">
      <strong>{f.label}</strong>
      {f.hint && <span className="muted">{f.hint}</span>}
      <label className="tick">
        <input type="checkbox" checked={!mine} onChange={e => setMine(!e.target.checked)} />
        <span className="muted">Use default ({from}){mine ? '' : `: ${show(f, fallback)}`}</span>
      </label>
      {mine && <><input type="hidden" name="own" value={k} /><Input name={k} f={f} value={own ?? fallback} label={f.label} /></>}
    </div>
  );
}

// Built from the list in src/lib/settings.ts. "defaults" is what applies without this level.
export function SettingsForm({ level, id, own, defaults, sources, groups }: {
  level: 'shop' | 'product' | 'order'; id?: string; own: Changes; defaults: Settings; sources: Partial<Record<Key, string>>; groups: Group[];
}) {
  return (
    <ActionForm action={saveSettings}>
      <input type="hidden" name="level" value={level} />
      <input type="hidden" name="id" value={id ?? ''} />
      {groups.map(g => {
        const keys = KEYS.filter(k => fieldOf(k).group === g && (level === 'shop' || !fieldOf(k).shopOnly));
        const changed = keys.filter(k => own[k] !== undefined).length;
        return keys.length > 0 && (
          <details className="card" key={g} open={groups.length === 1 || changed > 0}>
            <summary>{GROUPS[g]}{changed > 0 && <> <span className="count">{changed} own</span></>}</summary>
            <div>
              <input type="hidden" name="group" value={g} />
              {keys.map(k => <Setting key={k} k={k} own={own[k]} fallback={defaults[k] as Value} from={sources[k] ?? 'standard'} />)}
            </div>
          </details>
        );
      })}
      <div className="sticky"><button className="button primary" type="submit">Save settings</button></div>
    </ActionForm>
  );
}
