import type { Settings } from '../settings/fields.ts';

// Decides about time and approval, from the rules kept with a version, what happened, and
// the moment. Nothing else in the site has a time or a rule of its own.
// No Next.js and no database here, so it can be tested.

export type Rules = Settings;
export type Who = 'customer' | 'auto' | 'owner';

export interface Review {
  sentAt: Date;
  rules: Rules;
  limitMs: number;
  deadline: Date | null; // empty until the time starts, and while it is paused
  leftMs: number | null;
  paused: 'comment' | 'changes' | 'owner' | null;
  openedAt: Date | null;
  extended: boolean;
  decision: 'approved' | 'changes' | 'expired' | null;
  decidedAt: Date | null;
  decidedBy: Who | null;
}

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

/* ---------- time in the shop's zone ---------- */

const formats = new Map<string, Intl.DateTimeFormat>();
function local(at: number, zone: string) {
  let format = formats.get(zone);
  if (!format) {
    format = new Intl.DateTimeFormat('en-CA', {
      timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
    });
    formats.set(zone, format);
  }
  const p = Object.fromEntries(format.formatToParts(at).map(x => [x.type, Number(x.value)])) as Record<string, number>;
  return { year: p.year!, month: p.month!, day: p.day!, minutes: p.hour! * 60 + p.minute!, wall: Date.UTC(p.year!, p.month! - 1, p.day!, p.hour!, p.minute!, p.second!) };
}

// The moment a clock in that zone shows this time. A time skipped by a clock change moves on.
export function fromLocal(wall: number, zone: string): number {
  let at = wall;
  for (let i = 0; i < 3; i++) at += wall - local(at, zone).wall;
  return at;
}

const weekend = (at: number, zone: string) => {
  const { year, month, day } = local(at, zone);
  return [0, 6].includes(new Date(Date.UTC(year, month - 1, day)).getUTCDay());
};
const nextMidnight = (at: number, zone: string) => {
  const { year, month, day } = local(at, zone);
  return fromLocal(Date.UTC(year, month - 1, day + 1), zone);
};

const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

// The end of the quiet hours, if this moment is in them.
function quietEnd(at: number, r: Rules): number | null {
  const from = minutesOf(r.quietFrom), to = minutesOf(r.quietTo);
  if (!r.quiet || from === to) return null;
  const { year, month, day, minutes } = local(at, r.zone);
  const inside = from < to ? minutes >= from && minutes < to : minutes >= from || minutes < to;
  if (!inside) return null;
  const nextDay = from > to && minutes >= from ? 1 : 0;
  return fromLocal(Date.UTC(year, month - 1, day + nextDay, 0, to), r.zone);
}

// Adds time that counts, then moves the end out of quiet hours and weekends.
export function addTime(start: Date, ms: number, r: Rules): Date {
  let at = start.getTime();
  if (!r.skipWeekends) {
    at += ms;
  } else {
    for (let left = ms; ;) {
      const midnight = nextMidnight(at, r.zone);
      if (weekend(at, r.zone)) {
        at = midnight;
      } else if (at + left <= midnight) {
        at += left;
        break;
      } else {
        left -= midnight - at;
        at = midnight;
      }
    }
  }
  // Each step moves forward, and a weekend can be followed by quiet hours or the reverse.
  for (let i = 0; i < 6; i++) {
    const moved = r.skipWeekends && weekend(at, r.zone) ? nextMidnight(at, r.zone) : quietEnd(at, r);
    if (moved === null) break;
    at = moved;
  }
  return new Date(at);
}

// How much of the time between two moments counts.
export function timeBetween(from: Date, to: Date, r: Rules): number {
  let at = from.getTime();
  const end = to.getTime();
  if (end <= at) return 0;
  if (!r.skipWeekends) return end - at;
  let sum = 0;
  while (at < end) {
    const next = Math.min(end, nextMidnight(at, r.zone));
    if (!weekend(at, r.zone)) sum += next - at;
    at = next;
  }
  return sum;
}

/* ---------- a version's life ---------- */

export function send(rules: Rules, now: Date, previous: Review | null): Review {
  let limitMs = rules.limit * MINUTE;
  if (previous) {
    if (rules.nextVersion === 'own') limitMs = rules.nextLimit * MINUTE;
    // Never less than an hour (or the full time, if shorter): nobody can answer in two minutes.
    if (rules.nextVersion === 'left') limitMs = Math.max(Math.min(limitMs, 60 * MINUTE), left(previous, now) || limitMs);
  }
  // Without approval the version is final at once: no time runs, and nobody has to answer.
  if (!rules.needsApproval) {
    return { sentAt: now, rules, limitMs, deadline: null, leftMs: null, paused: null, openedAt: null, extended: false, decision: 'approved', decidedAt: now, decidedBy: 'owner' };
  }
  return {
    sentAt: now, rules, limitMs, deadline: rules.startsAt === 'sent' ? addTime(now, limitMs, rules) : null,
    leftMs: null, paused: null, openedAt: null, extended: false, decision: null, decidedAt: null, decidedBy: null,
  };
}

// Time left, or null if it has not started.
export function left(v: Review, now: Date): number | null {
  if (v.leftMs !== null) return v.leftMs;
  if (!v.deadline) return null;
  return timeBetween(v.decidedAt && v.decidedAt < now ? v.decidedAt : now, v.deadline, v.rules);
}

const decide = (v: Review, decision: Review['decision'], by: Who, at: Date): Review =>
  ({ ...v, decision, decidedBy: by, decidedAt: at });

// Applies a deadline that has passed. Must be the first step of every read and every change.
export function settle(v: Review, now: Date): Review {
  if (v.decision || v.paused || !v.deadline || now < v.deadline) return v;
  if (!v.openedAt && v.rules.unopened === 'wait') return v;
  const approve = v.rules.atEnd === 'approve' && (v.openedAt || v.rules.unopened === 'approve');
  return decide(v, approve ? 'approved' : 'expired', 'auto', v.deadline);
}

// Whether the customer may still answer.
export const isOpen = (v: Review) => v.decision === null || v.decision === 'expired';

const startAgain = (v: Review, now: Date): Review =>
  ({ ...v, deadline: addTime(now, v.limitMs, v.rules), leftMs: null, paused: null });

export function open(v: Review, now: Date): Review {
  if (v.openedAt) return v;
  const opened = { ...v, openedAt: now };
  if (v.decision || v.paused) return opened;
  // Either the time starts now, or it ran out while waiting for the page to be opened.
  return !v.deadline || now >= v.deadline ? startAgain(opened, now) : opened;
}

export function pause(v: Review, why: 'comment' | 'changes' | 'owner', now: Date): Review {
  if (v.decision || v.paused) return v;
  return { ...v, paused: why, leftMs: left(v, now) ?? v.limitMs, deadline: null };
}

export function resume(v: Review, now: Date): Review {
  if (!v.paused) return v;
  return { ...v, paused: null, leftMs: null, deadline: addTime(now, v.leftMs ?? v.limitMs, v.rules) };
}

export function comment(v: Review, now: Date): Review {
  return v.rules.commentPauses ? pause(v, 'comment', now) : v;
}

// The owner's answer ends a pause that a comment started.
export const answer = (v: Review, now: Date) => (v.paused === 'comment' ? resume(v, now) : v);

export function mayAskChange(v: Review, asked: number): 'yes' | 'extra' | 'no' {
  if (!isOpen(v)) return 'no';
  if (!v.rules.changesMax || asked < v.rules.changesMax) return 'yes';
  return v.rules.changesAfter === 'flag' ? 'extra' : 'no';
}

export function askChange(v: Review, now: Date): Review {
  if (v.rules.changeEffect === 'run') return v;
  if (v.rules.changeEffect === 'pause') return v.paused ? { ...v, paused: 'changes' } : pause(v, 'changes', now);
  return { ...decide(v, 'changes', 'customer', now), leftMs: left(v, now), deadline: null, paused: null };
}

export const approve = (v: Review, by: Who, now: Date): Review =>
  ({ ...decide(v, 'approved', by, now), leftMs: left(v, now), deadline: null, paused: null });

export const mayExtend = (v: Review) => v.rules.mayExtend && !v.extended && v.decision === null && !v.paused && v.deadline !== null;

export function extend(v: Review, ms: number, now: Date): Review {
  if (v.paused) return { ...v, leftMs: (v.leftMs ?? v.limitMs) + ms };
  // After the time ran out, or before it started, the extra time counts from now.
  const from = v.decision === null && v.deadline && v.deadline > now ? v.deadline : now;
  return { ...v, decision: null, decidedAt: null, decidedBy: null, leftMs: null, deadline: addTime(from, ms, v.rules) };
}

// The moment until which the customer may undo an approval, or null.
export function undoUntil(v: Review): Date | null {
  if (v.decision !== 'approved' || v.decidedBy === 'owner' || !v.rules.mayUndo || !v.decidedAt) return null;
  return new Date(v.decidedAt.getTime() + v.rules.undoFor * MINUTE);
}

// Asks the customer for an answer, also when none was needed before.
export function reopen(v: Review, now: Date): Review {
  return startAgain({ ...v, rules: { ...v.rules, needsApproval: true }, decision: null, decidedAt: null, decidedBy: null }, now);
}

export const setDeadline = (v: Review, at: Date): Review =>
  ({ ...v, decision: null, decidedAt: null, decidedBy: null, paused: null, leftMs: null, deadline: at });

// Whether the customer's code still works.
export function codeWorks(v: Review | null, now: Date): boolean {
  if (!v || v.decision !== 'approved' || !v.decidedAt || !v.rules.codeDays) return true;
  return now.getTime() < v.decidedAt.getTime() + v.rules.codeDays * DAY;
}

// Whether the page may say that no answer means approval.
export const approvesItself = (r: Rules) => r.atEnd === 'approve';
