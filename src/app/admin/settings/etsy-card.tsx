
import { db } from '@/core/db';
import { etsyRedirect } from '@/features/etsy/address';
import { etsyApp, readConnection } from '@/features/etsy/etsy';
import { when } from '@/features/orders/wording';
import { shop } from '@/features/settings/shop';
import { ActionForm } from '@/ui/action-form';
import { disconnect, syncNow } from './etsy-actions';

export async function EtsyCard({ said }: { said: string }) {
  const [connection, s] = [await readConnection(db()), await shop()];
  const ready = etsyApp() !== null;
  return (
    <section className="card" id="etsy">
      <h2>Etsy orders</h2>
      {said === 'connected' && <p role="status">Your shop is connected.</p>}
      {said === 'failed' && <p className="problem" role="alert">The shop was not connected. Please try again.</p>}
      {!ready ? (
        <p>Not set up yet. Ask Etsy for an API key, then set <code>ETSY_API_KEY</code> and <code>ETSY_SHARED_SECRET</code> and use <code>{etsyRedirect()}</code> as the callback address. Until then, add orders by hand.</p>
      ) : connection ? (
        <>
          <p>Connected to <strong>{connection.shopName || 'your shop'}</strong>. {connection.syncedAt ? `Last read ${when(connection.syncedAt, s.zone)}.` : 'Not read yet.'}</p>
          {connection.problem && <p className="problem">{connection.problem}</p>}
          <div className="row">
            <ActionForm action={syncNow}><button className="button primary" type="submit">Read new orders now</button></ActionForm>
            <ActionForm action={disconnect}><button className="button" type="submit">Disconnect</button></ActionForm>
          </div>
        </>
      ) : <p>Paid orders can be added by themselves. This site can only read them. <a className="button primary" href="/api/etsy/connect">Connect my Etsy shop</a></p>}
    </section>
  );
}
