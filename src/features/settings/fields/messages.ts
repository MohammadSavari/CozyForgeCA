import { long, type Field } from '../field-types.ts';

// The messages the owner copies to Etsy.
export const messageFields = {
  message: long('message', 'First version', 'Hi {name},\n\nYour design is ready! Please have a look and approve it, or tell us what to change:\n{link}\n\nYour code: {code}\n\n{terms}\n\nYou can also simply reply to this message.\n\n{shop}',
    '{terms} says what happens and when, from your settings.', ['{code}', '{terms}']),
  messageNext: long('message', 'New version', 'Hi {name},\n\nWe changed your design. Please have a look at version {version}:\n{link}\n\nYour code: {code}\n\n{terms}\n\nYou can also simply reply to this message.\n\n{shop}', undefined, ['{code}', '{terms}']),
  termsApprove: long('message', '{terms} with automatic approval', 'Please answer by {deadline}. Without an answer, the design is approved automatically at that time and we start engraving.', undefined, ['{deadline}']),
  termsOpened: long('message', '{terms} when the time starts on opening', 'You have {limit} from when you open the page. After that, the design is approved automatically and we start engraving.', undefined, ['{limit}']),
  termsFlag: long('message', '{terms} without automatic approval', 'Please answer within {limit}, so that we can start engraving.'),
} as const satisfies Record<string, Field>;
