import { etsyApp, readConnection, type Run, sync } from '../src/features/etsy/etsy.ts';
import { run, setting, withDatabase } from './connect.mts';

// Run by a Railway cron service. Does nothing until an Etsy shop is connected on the settings page.
await run('Etsy sync', async () => {
  const app = etsyApp();
  if (!app) return console.log('Etsy is not set up');
  await withDatabase('DATABASE_URL_DIRECT', async db => {
    if (!(await readConnection(db))) return console.log('No Etsy shop is connected');
    const inTransaction: Run = async task => {
      await db.query('begin');
      try {
        const result = await task(db);
        await db.query('commit');
        return result;
      } catch (error) {
        await db.query('rollback');
        throw error;
      }
    };
    console.log(`Added ${await sync(inTransaction, setting('AUTH_SECRET'), app)} orders`);
  });
});
