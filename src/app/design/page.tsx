import { CustomerView } from '@/components/customer-view';
import { NewCode } from '@/components/new-code';
import { transaction } from '@/lib/db';
import { openDesign } from '@/lib/orders';
import { requireCustomer } from '@/lib/session';

export default async function DesignPage() {
  const orderId = await requireCustomer();
  await transaction(t => openDesign(t, orderId));
  return <><NewCode /><CustomerView orderId={orderId} /></>;
}
