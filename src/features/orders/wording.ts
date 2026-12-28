import type { Review } from './rules.ts';
import { durationText } from '../settings/duration.ts';
import type { Settings } from '../settings/fields.ts';
import { fill } from '../settings/text.ts';

// Texts put together from the settings. No Next.js here, so it can be tested.

export const when = (date: Date, zone: string) => new Intl.DateTimeFormat('en-CA', {
  timeZone: zone, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
}).format(date);

// With the year, for lists that go back a long time.
export const whenExactly = (date: Date, zone: string) => new Intl.DateTimeFormat('en-CA', {
  timeZone: zone, weekday: 'short', year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
}).format(date);

export function span(ms: number): string {
  const minutes = Math.max(0, Math.ceil(ms / 60_000));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  return hours < 48 ? `${hours} h ${minutes % 60} min` : `${Math.floor(hours / 24)} days ${hours % 24} h`;
}

// The message the owner copies. "s" are the order's settings of now, "review" what sending now would give.
export function messageToCopy(s: Settings, review: Review, v: { name: string; code: string; site: string; number: number }): string {
  const { rules } = review;
  const values = {
    name: v.name, code: v.code, version: v.number, shop: s.shopName, limit: durationText(Math.round(review.limitMs / 60_000)),
    // Behind "#", so the code never appears in the server's logs.
    link: `${v.site}/#${v.code}`, deadline: review.deadline ? when(review.deadline, rules.zone) : durationText(Math.round(review.limitMs / 60_000)),
  };
  if (!rules.needsApproval) return fill(s.messageFinal, values);
  const terms = fill(rules.atEnd === 'flag' ? s.termsFlag : review.deadline ? s.termsApprove : s.termsOpened, values);
  return fill(v.number > 1 ? s.messageNext : s.message, { ...values, terms });
}

// What the customer reads about the state of their design. {deadline} and {decided} are filled in by
// the browser, in the customer's own time zone.
export function stateText(s: Settings, v: Review | null): string {
  if (!v) return s.nothingYet;
  if (v.decision === 'approved' && !v.rules.needsApproval) return s.finalText;
  if (v.decision === 'approved') return v.decidedBy === 'customer' ? s.approvedText : v.decidedBy === 'auto' ? s.approvedAutoText : s.approvedOwnerText;
  if (v.decision === 'changes') return s.changesText;
  if (v.decision === 'expired') return s.expiredText;
  if (v.paused || !v.deadline) return s.waitingPaused;
  return v.rules.atEnd === 'approve' ? s.waitingApprove : s.waitingFlag;
}

export const sizeText = (width: number | null, height: number | null) => (width && height ? `${Math.round(width)} × ${Math.round(height)} mm` : '');
