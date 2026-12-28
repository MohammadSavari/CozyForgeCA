import type { Database } from '../../core/db.ts';
import { Refused } from '../../core/refused.ts';
import { seal, unseal } from '../../core/secrets.ts';
import { codeHash, newCode } from './codes.ts';

// Adding, changing and deleting orders, and their codes.

export interface OrderInput {
  productId: string | null;
  customerName: string;
  item: string;
  personalization: string;
  note: string;
}

function checkedOrder(input: OrderInput): OrderInput {
  const customerName = input.customerName.trim();
  if (!customerName) throw new Refused('Enter the customer’s name.');
  const cut = (text: string, max: number) => text.replaceAll('\r\n', '\n').trim().slice(0, max);
  return {
    productId: input.productId && /^\d{1,18}$/.test(input.productId) ? input.productId : null, customerName: customerName.slice(0, 200),
    item: cut(input.item, 300), personalization: cut(input.personalization, 8000), note: cut(input.note, 8000),
  };
}

export async function createOrder(t: Database, secret: string, input: OrderInput,
  etsy?: { receiptId: string; transactionId: string; quantity: number; createdAt: Date },
  shop?: { quantity: number; contact: string; drawn: object | null }): Promise<string | null> {
  const o = checkedOrder(input);
  const code = newCode();
  const { rows } = await t.query(
    `insert into orders (product_id, customer_name, item, personalization, note, code_hash, code_sealed, source, etsy_receipt_id, etsy_transaction_id, quantity, created_at, contact, drawn)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, coalesce($12, now()), $13, $14)
     on conflict (etsy_transaction_id) do nothing returning id::text`,
    [o.productId, o.customerName, o.item, o.personalization, o.note, codeHash(secret, code), seal(secret, 'code', code),
      etsy ? 'etsy' : shop ? 'shop' : 'manual', etsy?.receiptId ?? null, etsy?.transactionId ?? null, etsy?.quantity ?? shop?.quantity ?? 1, etsy?.createdAt ?? null, shop?.contact ?? '', shop?.drawn ? JSON.stringify(shop.drawn) : null]);
  return (rows[0]?.id as string | undefined) ?? null; // null: this Etsy item is already here
}

export async function updateOrder(t: Database, id: string, input: OrderInput) {
  const o = checkedOrder(input);
  await t.query('update orders set product_id = $2, customer_name = $3, item = $4, personalization = $5, note = $6 where id = $1',
    [id, o.productId, o.customerName, o.item, o.personalization, o.note]);
}

export async function deleteOrder(t: Database, orderId: string) {
  await t.query('delete from orders where id = $1', [orderId]);
}

export async function readOrderCode(db: Database, secret: string, id: string): Promise<string | null> {
  const { rows } = await db.query('select code_sealed from orders where id = $1', [id]);
  return rows[0] ? unseal(secret, 'code', rows[0].code_sealed as Uint8Array) : null;
}

// The old code stops working, and everyone who used it is signed out.
export async function replaceCode(t: Database, secret: string, id: string) {
  const code = newCode();
  await t.query('update orders set code_hash = $2, code_sealed = $3 where id = $1', [id, codeHash(secret, code), seal(secret, 'code', code)]);
  await t.query('delete from sessions where order_id = $1', [id]);
}

export async function markRead(db: Database, orderId: string) {
  await db.query("update comments set read_at = now() where order_id = $1 and author = 'customer' and read_at is null", [orderId]);
}
