/* eslint-disable @next/next/no-img-element -- private pictures, which the image optimizer must not keep */
import { when } from '@/features/orders/wording';
import { StudioPicture } from '@/features/studios/studio-picture';
import { Progress } from '@/ui/progress';
import { StateBadge } from '../../../state-badge';
import type { OrderView } from '../load';

// The design, where the order stands, and the one thing to do now.
export function Head({ view }: { view: OrderView }) {
  const { designs, order, s, state, product, next, at, track } = view;
  const picture = designs[0];
  return (
    <section className="order-head mid">
      {picture ? <a className="stage" href={`/files/${picture.id}/preview`} target="_blank" rel="noopener"><img src={`/files/${picture.id}/preview`} alt="The newest design" /></a> : <StudioPicture slug={product?.studio ?? ''} />}
      <div className="stack">
        <div className="row between">
          <h1>{order.customerName}</h1>
          <StateBadge s={s} state={state} step={order.step} />
        </div>
        <p className="muted">
          {[`Order #${order.id}`, order.receiptId ? `Etsy ${order.receiptId}` : '', order.source === 'shop' ? 'from the shop page' : '', order.productName, order.item, order.quantity > 1 ? `${order.quantity} pieces` : '', when(order.createdAt, s.zone)].filter(Boolean).join(' · ')}
        </p>
        <Progress steps={track} now={Math.min(at, track.length - 1)} done={at >= track.length} />
        {next && <p><a className="button primary" href={next[0]}>{next[1]}</a></p>}
      </div>
    </section>
  );
}
