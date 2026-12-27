import { expect, it } from 'vitest';
import { payload, state, token, useTemporaryStore } from './helpers.ts';

useTemporaryStore();
const { previousLiquiditySnapshot } = await import('../server/store.ts');
const { writeStore } = await import('../server/storage/store.ts');

it('skips an unpaired latest snapshot and a pool switch to find the newest readable map', async () => {
  const at = (hour: number) => new Date(Date.UTC(2026, 11, 15, hour));
  const inputs = [
    { hour: 1, pool: 'pool-a', reserveUsd: 100 },
    { hour: 7, pool: 'pool-a', reserveUsd: 125 },
    { hour: 8, pool: 'pool-b', reserveUsd: 90 },
    { hour: 18, pool: 'pool-b', reserveUsd: 110 },
  ];
  const ids: number[] = [];
  for (const { hour, pool, reserveUsd } of inputs) {
    ids.push(await writeStore(async (draft) => {
      (await draft.tokens()).set('example', token('example', { pool: 'pool-b' }));
      return draft.addSnapshot({ asOf: at(hour), source: 'test', payload, rows: [state('example', 'Alive', { pool, reserveUsd })], moves: [] });
    }));
  }
  expect(await previousLiquiditySnapshot(at(18))).toBe(ids[1]);
  expect(await previousLiquiditySnapshot(at(7))).toBeUndefined();
});
