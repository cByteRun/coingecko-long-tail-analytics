import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { fileURLToPath } from 'node:url';
import { afterAll, expect, it, vi } from 'vitest';
import { snapshots, tokenStates, tokens } from '../server/db/schema.ts';
import type { Metrics } from '../shared/types.ts';

vi.mock('../server/db/client.ts', () => ({ db: async () => database }));

import { previousLiquiditySnapshot } from '../server/store.ts';

const client = new PGlite();
const database = drizzle(client);
afterAll(() => client.close());

it('skips an unpaired latest snapshot and a pool switch to find the newest readable map', async () => {
  await migrate(database, { migrationsFolder: fileURLToPath(new URL('../drizzle', import.meta.url)) });
  const at = (hour: number) => new Date(Date.UTC(2026, 11, 15, hour));
  await database.insert(tokens).values({
    mint: 'example', pool: 'pool-b', symbol: 'EX', name: 'Example', dex: 'raydium',
    launchpad: 'Unknown', firstSeenAt: at(1), sources: [],
  });
  const inputs = [
    { hour: 1, pool: 'pool-a', reserveUsd: 100 },
    { hour: 7, pool: 'pool-a', reserveUsd: 125 },
    { hour: 8, pool: 'pool-b', reserveUsd: 90 },
    { hour: 18, pool: 'pool-b', reserveUsd: 110 },
  ];
  const saved = await database.insert(snapshots).values(inputs.map(({ hour }) => ({
    asOf: at(hour), source: 'test', payload: { trending: [], requests: 0, errors: [] },
  }))).returning({ id: snapshots.id });
  await database.insert(tokenStates).values(inputs.map(({ hour, pool, reserveUsd }, index) => ({
    snapshotId: saved[index].id, mint: 'example', asOf: at(hour), state: 'Alive', score: 0, signals: [], why: '',
    metrics: { pool, reserveUsd } as Metrics,
  })));
  expect(await previousLiquiditySnapshot(at(18))).toBe(saved[1].id);
  expect(await previousLiquiditySnapshot(at(7))).toBeUndefined();
});
