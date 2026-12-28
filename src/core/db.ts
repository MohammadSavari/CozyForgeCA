import 'server-only';
import path from 'node:path';
import type { PGlite } from '@electric-sql/pglite';
import pg from 'pg';
import { databaseUrl } from '../../db/connect.mts';
import { applyMigrations, type Database } from '../../db/migrations.mts';
import { localFolder } from '../../db/storage.mts';

export type { Database };

// Kept on globalThis so reloading code during development does not open more connections.
const shared = globalThis as unknown as { pool?: pg.Pool; local?: Promise<PGlite> };

function pool(): pg.Pool {
  if (!shared.pool) {
    shared.pool = new pg.Pool({
      connectionString: databaseUrl('DATABASE_URL'),
      max: 5,
      connectionTimeoutMillis: 10_000,
    });
    // An idle connection may be closed by the database. The pool opens a new one when needed.
    shared.pool.on('error', () => console.error('An idle database connection was closed'));
  }
  return shared.pool;
}

/* With LOCAL_DATA set, the database is a folder on this computer. */

type Queries = Pick<PGlite, 'query' | 'exec'>;
const adapt = (p: Queries): Database => ({
  async query(sql, values) {
    if (values) return p.query<Record<string, unknown>>(sql, values);
    return { rows: ((await p.exec(sql)).at(-1)?.rows ?? []) as Record<string, unknown>[] };
  },
});

function local(folder: string): Promise<PGlite> {
  shared.local ??= (async () => {
    const { PGlite } = await import('@electric-sql/pglite');
    const { mkdir } = await import('node:fs/promises');
    const place = path.join(/* turbopackIgnore: true */ folder, 'database');
    await mkdir(place, { recursive: true });
    const p = new PGlite(place);
    await applyMigrations(adapt(p));
    return p;
  })();
  return shared.local;
}

export function db(): Database {
  const folder = localFolder();
  if (!folder) return pool();
  return { query: async (sql, values) => adapt(await local(folder)).query(sql, values) };
}

export async function transaction<T>(task: (client: Database) => Promise<T>): Promise<T> {
  const folder = localFolder();
  if (folder) return (await local(folder)).transaction(t => task(adapt(t as unknown as Queries))) as Promise<T>;
  const client = await pool().connect();
  try {
    await client.query('begin');
    const result = await task(client);
    await client.query('commit');
    client.release();
    return result;
  } catch (error) {
    client.release(true); // closing the connection also undoes the transaction
    throw error;
  }
}
