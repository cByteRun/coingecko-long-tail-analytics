import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { query, end, migrate, instance, Pool } = vi.hoisted(() => ({
  query: vi.fn(),
  end: vi.fn(),
  migrate: vi.fn(),
  instance: {},
  Pool: vi.fn(),
}));
vi.mock('pg', () => ({ default: { Pool } }));
vi.mock('drizzle-orm/node-postgres', () => ({ drizzle: () => instance }));
vi.mock('drizzle-orm/node-postgres/migrator', () => ({ migrate }));

const migrationsFolder = fileURLToPath(new URL('../drizzle', import.meta.url));
const journal = JSON.parse(readFileSync(`${migrationsFolder}/meta/_journal.json`, 'utf8')) as {
  entries: { when: number }[];
};
const newest = Math.max(...journal.entries.map(({ when }) => when));

beforeEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
  vi.stubEnv('DATABASE_URL', 'postgres://localhost/token-pulse-test');
  Pool.mockImplementation(function () { return { query, end }; });
  end.mockResolvedValue(undefined);
});

afterEach(() => vi.unstubAllEnvs());

describe('hosted database startup', () => {
  it('shares one connection and skips the migrator when the journal is current', async () => {
    query.mockResolvedValue({ rows: [{ last: String(newest) }] });
    const { db } = await import('../server/db/client.ts');

    const ready = db();
    expect(db()).toBe(ready);
    expect(await ready).toBe(instance);
    expect(Pool).toHaveBeenCalledTimes(1);
    expect(query).toHaveBeenCalledExactlyOnceWith(
      'select max(created_at)::text as last from drizzle.__drizzle_migrations',
    );
    expect(migrate).not.toHaveBeenCalled();
  });

  it.each([
    ['an older migration', String(newest - 1)],
    ['an empty journal', null],
  ])('runs the migrator with %s', async (_label, last) => {
    query.mockResolvedValue({ rows: [{ last }] });
    const { db } = await import('../server/db/client.ts');

    expect(await db()).toBe(instance);
    expect(migrate).toHaveBeenCalledExactlyOnceWith(instance, { migrationsFolder });
  });

  it('runs the migrator if the migration table does not exist', async () => {
    query.mockRejectedValue(Object.assign(new Error('missing relation'), { code: '42P01' }));
    const { db } = await import('../server/db/client.ts');

    expect(await db()).toBe(instance);
    expect(migrate).toHaveBeenCalledTimes(1);
  });

  it('preserves a quota error, skips DDL and reconnects when the hosted database recovers', async () => {
    const quota = new Error('Your account or project has exceeded the quota.');
    query.mockRejectedValueOnce(quota).mockResolvedValueOnce({ rows: [{ last: String(newest) }] });
    const { db, DatabaseUnavailable } = await import('../server/db/client.ts');

    const failed = db();
    expect(db()).toBe(failed);
    await expect(failed).rejects.toBeInstanceOf(DatabaseUnavailable);
    await expect(failed).rejects.toHaveProperty('cause', quota);
    expect(migrate).not.toHaveBeenCalled();
    expect(end).toHaveBeenCalledTimes(1);

    await expect(db()).resolves.toBe(instance);
    expect(Pool).toHaveBeenCalledTimes(2);
    expect(end).toHaveBeenCalledTimes(1);
  });
});
