import { DAY, choice, duration, onOff, type Field } from '../field-types.ts';

// Time, approval, comments and access: what the rules in features/orders/rules.ts decide with.
export const approvalFields = {
  needsApproval: onOff('approval', 'The customer approves the design', true, 'Off: the design is final as soon as you confirm it, and the customer only looks at it. A design that is already waiting for an answer keeps waiting; you can approve it yourself on its order.'),
  lateComments: onOff('approval', 'The customer can comment after approval', true, 'Also when no approval is needed. A change here also counts for designs that are already approved.'),

  limit: duration('time', 'How long the customer has', DAY),
  startsAt: choice('time', 'The time starts', { sent: 'when I send the design', opened: 'when the customer first opens it' }, 'sent'),
  skipWeekends: onOff('time', 'Weekends do not count', false),
  quiet: onOff('time', 'Never end during quiet hours', false, 'A deadline in the quiet hours moves to their end.'),
  quietFrom: { type: 'time', group: 'time', label: 'Quiet hours start', start: '22:00' },
  quietTo: { type: 'time', group: 'time', label: 'Quiet hours end', start: '08:00' },
  zone: { type: 'zone', group: 'time', label: 'Shop time zone', start: 'America/Toronto', shopOnly: true, hint: 'Used for weekends, quiet hours and the times you see.' },

  atEnd: choice('end', 'When the time is up', { approve: 'approve the design automatically', flag: 'only tell me, and I decide' }, 'approve'),
  unopened: choice('end', 'If the customer never opened the page', { approve: 'do the same', flag: 'only tell me, and I decide', wait: 'wait, and start the time when they open it' }, 'approve'),

  commentPauses: onOff('comments', 'A comment pauses the time until I answer', false),
  changeEffect: choice('comments', 'Asking for a change', { stop: 'stops the time until I send a new version', pause: 'pauses the time; they can still approve', run: 'does not stop the time' }, 'stop'),
  nextVersion: choice('comments', 'A new version gets', { full: 'the full time again', own: 'a time of its own (below)', left: 'the time that was left' }, 'full', 'The time that was left is never less than an hour.'),
  nextLimit: duration('comments', 'Time for a new version', DAY, 'Used only when a new version has a time of its own.'),
  changesMax: { type: 'number', group: 'comments', label: 'Change requests included', start: 0, min: 0, max: 100, hint: '0 = no limit' },
  changesAfter: choice('comments', 'After the last included change', { block: 'they can only comment or approve', flag: 'they can still ask, and I see it is an extra one' }, 'flag'),

  mayExtend: onOff('customer', 'May ask once for more time', false),
  extendBy: duration('customer', 'How much more time', DAY),
  mayUndo: onOff('customer', 'May undo an approval', false, 'Never after you have set a step such as "Engraved".'),
  undoFor: duration('customer', 'How long they can undo it', 60),
  checklist: { type: 'lines', group: 'customer', label: 'To tick before approving, one per line', start: ['I checked the spelling, names and dates.'], max: 10 },
  showOld: onOff('customer', 'Can see earlier versions', true),

  codeDays: { type: 'number', group: 'access', label: 'Days the code works after approval', start: 90, min: 0, max: 3650, hint: '0 = always' },
  sessionDays: { type: 'number', group: 'access', label: 'Days a customer stays signed in', start: 30, min: 1, max: 365, shopOnly: true },
} as const satisfies Record<string, Field>;
