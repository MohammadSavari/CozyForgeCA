import { CustomerView } from '@/components/customer-view';
import { NewCode } from '@/components/new-code';
import { logVisit } from '@/lib/accounts';
import { transaction } from '@/lib/db';
import { openDesign } from '@/lib/orders';
import { requireCustomer } from '@/lib/session';

export default async function DesignPage() {
  const orderId = await requireCustomer();
  await transaction(async t => {
    await openDesign(t, orderId);
    await logVisit(t, orderId);
  });
  return <><NewCode /><CustomerView orderId={orderId} /></>;
}
