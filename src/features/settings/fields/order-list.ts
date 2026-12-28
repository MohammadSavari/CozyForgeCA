import { type Field } from '../field-types.ts';

// Names and colours in the owner’s list of orders.
export const orderListFields = {
  nameDesign: { type: 'text', group: 'list', label: 'No design sent yet', start: 'To design #8a6d00', max: 60, shopOnly: true, hint: 'A name, and a colour such as #1b64be if you like.' },
  nameWaiting: { type: 'text', group: 'list', label: 'Waiting for the customer', start: 'Waiting #1b64be', max: 60, shopOnly: true },
  nameChanges: { type: 'text', group: 'list', label: 'Change requested', start: 'Change requested #b3261e', max: 60, shopOnly: true },
  nameExpired: { type: 'text', group: 'list', label: 'Time is up, you decide', start: 'Your decision #b3261e', max: 60, shopOnly: true },
  nameApproved: { type: 'text', group: 'list', label: 'Approved', start: 'Approved #006c10', max: 60, shopOnly: true },
  steps: { type: 'lines', group: 'list', label: 'Your steps after approval, one per line', start: ['Engraved #6b3fa0', 'Packed #6b3fa0', 'Shipped #666666'], max: 12, shopOnly: true, hint: 'A name, and a colour if you like.' },
} as const satisfies Record<string, Field>;
