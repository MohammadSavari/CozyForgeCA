
import { transaction } from '@/core/db';
import { logVisit } from '@/features/access/logins';
import { requireCustomer } from '@/features/access/session';
import { openDesign } from '@/features/orders/customer';
import { CustomerView } from './customer-view';
import { NewCode } from './new-code';

export default async function DesignPage() {
  const orderId = await requireCustomer();
  await transaction(async t => {
    await openDesign(t, orderId);
    await logVisit(t, orderId);
  });
  return <><NewCode /><CustomerView orderId={orderId} /></>;
}
