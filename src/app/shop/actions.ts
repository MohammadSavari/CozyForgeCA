'use server';

import { redirect } from 'next/navigation';
import { transaction } from '@/core/db';
import { authSecret } from '@/core/env';
import { field, type Answer } from '@/core/form';
import { limiter } from '@/core/limit';
import { Refused } from '@/core/refused';
import { createSession, networkOf } from '@/features/access/accounts';
import { CUSTOMER_COOKIE } from '@/features/access/cookies';
import { networkAddress, startSession } from '@/features/access/session';
import { answersText, OPTIONAL, readDrawn, readEmail } from '@/features/listings/buy';
import { priceText, readListing } from '@/features/listings/listings';
import { createOrder } from '@/features/orders/manage';
import { isOpen, shop } from '@/features/settings/shop';
import { STUDIOS } from '@/features/studios/studios';

const allowed = limiter(6, 100, 3_600_000);

export async function placeOrder(_: Answer, form: FormData): Promise<Answer> {
  // Read before the transaction: inside it, a second connection could wait for the first one forever.
  const [s, open, address] = [await shop(), await isOpen('shop'), await networkAddress()];
  if (field(form, 'website')) return { problem: 'The order was not sent. Please try again.' }; // only robots see this field
  let token: string;
  try {
    token = await transaction(async t => {
      const l = await readListing(t, field(form, 'listing', 18));
      if (!l?.active || !open) throw new Refused('This lamp cannot be ordered at the moment.');
      const drawn = readDrawn(field(form, 'drawn', 40_000), l.studio);
      const asks = drawn ? [] : STUDIOS.find(x => x.slug === l.studio)?.asks ?? [];
      const answers = asks.map((a): [string, string] => [a, field(form, `ask:${a}`, 200)]);
      const missing = answers.find(([a, v]) => !OPTIONAL.includes(a) && !v.trim());
      if (missing) throw new Refused(`Please fill in “${missing[0]}”.`);
      const words = field(form, 'words', 2000);
      if (!drawn && !asks.length && !words.trim()) throw new Refused('Please write what should be on your lamp.');
      const quantity = Number(field(form, 'quantity', 5));
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) throw new Refused('The quantity must be from 1 to 20.');
      const contact = readEmail(field(form, 'email', 300)), customerName = field(form, 'customer', 200).trim();
      if (!customerName) throw new Refused('Enter your name.');
      if (!allowed(networkOf(address))) throw new Refused('Too many orders at once. Please try again in an hour.');
      if (!drawn) answers.unshift(['Style', field(form, 'style', 100)]);
      const orderId = (await createOrder(t, authSecret(), {
        productId: l.productId, customerName, item: `${l.title} (${quantity} × ${priceText(l.priceCents, s.currency)})`,
        personalization: answersText(answers, [words, field(form, 'more', 2000)].map(x => x.trim()).filter(Boolean).join('\n'), !!drawn), note: '',
      }, undefined, { quantity, contact, drawn }))!;
      return createSession(t, authSecret(), { owner: false, orderId }, s.sessionDays);
    });
  } catch (error) {
    if (error instanceof Refused) return { problem: error.message };
    throw error;
  }
  await startSession(CUSTOMER_COOKIE, token, s.sessionDays);
  redirect('/shop/thanks');
}
