import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import * as schema from './schema.ts';

export type Db = NodePgDatabase<typeof schema>;

const migrationsFolder = fileURLToPath(new URL('../../drizzle', import.meta.url));
let ready: Promise<Db> | undefined;

/** Neon Postgres when DATABASE_URL is set, otherwise an embedded Postgres (PGlite) in data/pglite. */
export function db(): Promise<Db> {
  ready ??= (async () => {
    const url = process.env.DATABASE_URL?.trim();
    if (url) {
      const { default: pg } = await import('pg');
      const { drizzle } = await import('drizzle-orm/node-postgres');
      const { migrate } = await import('drizzle-orm/node-postgres/migrator');
      const pool = new pg.Pool({ connectionString: url, max: 5, ssl: url.includes('localhost') ? undefined : { rejectUnauthorized: true } });
      const instance = drizzle(pool, { schema });
      await migrate(instance, { migrationsFolder });
      return instance;
    }
    const { PGlite } = await import('@electric-sql/pglite');
    const { drizzle } = await import('drizzle-orm/pglite');
    const { migrate } = await import('drizzle-orm/pglite/migrator');
    // PGLITE_DIR points scripts at a copy of the database, so they never share files with a running server.
    const directory = process.env.PGLITE_DIR?.trim() || fileURLToPath(new URL('../../data/pglite', import.meta.url));
    mkdirSync(directory, { recursive: true });
    const instance = drizzle(new PGlite(directory), { schema });
    await migrate(instance, { migrationsFolder });
    return instance as unknown as Db;
  })();
  return ready;
}
