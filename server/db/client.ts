import { closeSync, mkdirSync, openSync, readFileSync, rmSync, writeSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import * as schema from './schema.ts';

export type Db = NodePgDatabase<typeof schema>;

const migrationsFolder = fileURLToPath(new URL('../../drizzle', import.meta.url));
let ready: Promise<Db> | undefined;

export class DatabaseUnavailable extends Error {
  constructor(cause: unknown) {
    super('Could not initialize the snapshot database.', { cause });
  }
}

/**
 * One process per PGlite directory. PGlite has no lock of its own: a second process that opens a directory in use
 * recovers the WAL and writes a checkpoint that the first process then overwrites, and the next start finds no valid
 * checkpoint. The lock file beside the directory holds the owner's PID; a second process stops with a clear error.
 */
export function lockDirectory(directory: string, pid = process.pid) {
  const path = `${directory}.lock`;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const fd = openSync(path, 'wx');
      writeSync(fd, String(pid));
      closeSync(fd);
      const release = () => {
        process.removeListener('exit', release);
        try { if (readFileSync(path, 'utf8').trim() === String(pid)) rmSync(path); } catch { /* already gone */ }
      };
      process.once('exit', release);
      return release;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
      const owner = Number(readFileSync(path, 'utf8').trim());
      if (owner && owner !== pid && alive(owner)) {
        throw new Error(`The database in ${directory} is open in process ${owner}. Stop it, or point PGLITE_DIR at a copy made while it is stopped.`);
      }
      rmSync(path, { force: true }); // left by a process that is gone
    }
  }
  throw new Error(`Could not lock ${directory}.`);
}

function alive(pid: number) {
  try { process.kill(pid, 0); return true; } catch (error) { return (error as NodeJS.ErrnoException).code === 'EPERM'; }
}

/** Only a missing migration journal indicates an uninitialized schema. */
async function migrated(pool: { query: (text: string) => Promise<{ rows: { last: string | null }[] }> }) {
  try {
    const journal = JSON.parse(readFileSync(`${migrationsFolder}/meta/_journal.json`, 'utf8')) as { entries: { when: number }[] };
    const newest = Math.max(...journal.entries.map((entry) => entry.when));
    const { rows } = await pool.query('select max(created_at)::text as last from drizzle.__drizzle_migrations');
    return rows[0]?.last != null && Number(rows[0].last) >= newest;
  } catch (error) {
    const code = (error as { code?: string })?.code;
    if (code === '42P01' || code === '3F000') return false;
    throw error;
  }
}

/** Neon Postgres when DATABASE_URL is set, otherwise an embedded Postgres (PGlite) in data/pglite. */
export function db(): Promise<Db> {
  const url = process.env.DATABASE_URL?.trim();
  ready ??= (async () => {
    if (url) {
      const { default: pg } = await import('pg');
      const { drizzle } = await import('drizzle-orm/node-postgres');
      const { migrate } = await import('drizzle-orm/node-postgres/migrator');
      // Neon: use the pooled (-pooler) connection string, so serverless instances share server-side connections.
      const pool = new pg.Pool({ connectionString: url, max: 5, connectionTimeoutMillis: 15000, ssl: url.includes('localhost') ? undefined : { rejectUnauthorized: true } });
      const instance = drizzle(pool, { schema });
      // Every cold serverless instance opens the database. One query tells whether the newest migration is applied;
      // only then is the migrator (several statements and round trips) skipped.
      try {
        if (!(await migrated(pool))) await migrate(instance, { migrationsFolder });
        return instance;
      } catch (error) {
        await pool.end().catch(() => undefined);
        throw error;
      }
    }
    const { PGlite } = await import('@electric-sql/pglite');
    const { drizzle } = await import('drizzle-orm/pglite');
    const { migrate } = await import('drizzle-orm/pglite/migrator');
    // PGLITE_DIR points scripts at a copy of the database, so they never share files with a running server.
    const directory = process.env.PGLITE_DIR?.trim() || fileURLToPath(new URL('../../data/pglite', import.meta.url));
    mkdirSync(directory, { recursive: true });
    const release = lockDirectory(directory);
    let client: InstanceType<typeof PGlite> | undefined;
    let instance;
    try {
      client = new PGlite(directory);
      instance = drizzle(client, { schema });
      await migrate(instance, { migrationsFolder });
    } catch (error) {
      await client?.close().catch(() => undefined);
      release();
      throw error;
    }
    const opened = client;
    // A clean shutdown writes a checkpoint, so the next start needs no recovery.
    for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => {
      setTimeout(() => process.exit(0), 5000).unref();
      void opened.close().finally(() => process.exit(0));
    });
    return instance as unknown as Db;
  })().catch((error: unknown) => {
    ready = undefined;
    throw new DatabaseUnavailable(error);
  });
  return ready;
}
