import { describe, expect, it } from 'vitest';
import { methodology } from '../shared/methodology.ts';
import { categoryMap, poolDepth } from '../server/lifecycle/depth.ts';
import type { State } from '../shared/types.ts';

/** Pool depth and category map, docs/METHODOLOGY.md#depth-and-category. Pools and tokens here are synthetic. */
const metrics = (reserveUsd: number | null, volume = 1000) => ({ reserveUsd, volume: { h24: volume }, wallets: { h24: 10 } }) as never;

describe('poolDepth', () => {
  it('puts the ladder against the main reserve and names the Exit bands', () => {
    const depth = poolDepth({
      token: { launchpad: 'Pump.fun', dex: 'pumpswap', pool: 'p1', metrics: metrics(20000) },
      pools: [{ pool: 'p1', dex: 'PumpSwap', main: true, reserveUsd: 20000 }, { pool: 'p2', dex: 'Meteora', main: false, reserveUsd: 5000 }, { pool: 'p3', dex: 'Orca', main: false, reserveUsd: null }],
      holderUsd: 3000, seed: 's',
    });
    expect(depth.pools.map((pool) => pool.dex)).toEqual(['PumpSwap', 'Meteora']);
    expect(depth.allReserve).toBe(25000);
    expect(depth.ladder.map((rung) => rung.usd)).toEqual(methodology.depthMap.ladderUsd);
    expect(depth.ladder.find((rung) => rung.usd === 1000)?.level).toBe('High');
    expect(depth.ladder.find((rung) => rung.usd === 100000)?.level).toBe('Low');
    expect(depth.bands).toEqual({ highUsd: 20000 * methodology.exit.high, mediumUsd: 20000 * methodology.exit.medium });
    expect(depth.text.join(' ')).toMatch(/Estimate by reserve/);
  });

  it('sums positive pool reserves while sizing positions against the supplemental main reserve', () => {
    const depth = poolDepth({
      token: { launchpad: 'Pump.fun', dex: 'pumpswap', pool: 'main', metrics: metrics(10000) },
      pools: [
        { pool: 'other', dex: 'Raydium', main: false, reserveUsd: 80000 },
        { pool: 'main', dex: 'PumpSwap', main: true, reserveUsd: 20000 },
        { pool: 'empty', dex: 'Orca', main: false, reserveUsd: 0 },
      ],
      holderUsd: null, seed: 's',
    });
    expect(depth).toMatchObject({ allReserve: 100000, mainReserve: 20000 });
    expect(depth.pools.map(({ pool }) => pool)).toEqual(['other', 'main']);
    expect(depth.ladder.find(({ usd }) => usd === 1000)).toMatchObject({ share: 0.05, level: 'High' });
  });

  it('falls back to the snapshot reserve, then to a coverage line', () => {
    expect(poolDepth({ token: { launchpad: 'X', dex: 'orca', pool: 'p', metrics: metrics(5000) }, pools: [], holderUsd: null, seed: 's' }).pools).toHaveLength(1);
    const none = poolDepth({ token: { launchpad: 'X', dex: 'orca', pool: 'p', metrics: metrics(null) }, pools: [], holderUsd: null, seed: 's' });
    expect(none.bands).toBeNull();
    expect(none.text[0]).toMatch(/No pool reserve/);
  });
});

describe('categoryMap', () => {
  const row = (mint: string, reserve: number, state: State, sector = 'Meme') =>
    ({ mint, symbol: mint, image: null, state, sector, launchpad: 'Pump.fun', metrics: metrics(reserve) }) as never;
  const rows = [
    ...Array.from({ length: 12 }, (_, i) => row(`deep${i}`, 50000 + i, i < 9 ? 'Alive' : 'Dormant')),
    ...Array.from({ length: 12 }, (_, i) => row(`thin${i}`, 500 + i, i < 2 ? 'Alive' : 'Dormant')),
  ];

  it('ranks depth and counts active tokens by band', () => {
    const map = categoryMap({ token: rows[0] as never, rows, seed: 's' });
    expect(map).toMatchObject({ key: 'sector', name: 'Meme', n: 24 });
    expect(map.rank).toBe(12);
    expect(map.bands.find((band) => band.band === 'High')).toEqual({ band: 'High', n: 12, active: 9 });
    expect(map.points.filter((point) => point.self)).toHaveLength(1);
    expect(map.text.join(' ')).toMatch(/9.*of.*12.*Exit.*Low.*2.*of.*12/);
  });

  it('reads an unclassified token against its launchpad', () => {
    const token = row('x', 1000, 'Alive', 'Unclassified');
    expect(categoryMap({ token, rows: [...rows, token], seed: 's' })).toMatchObject({ key: 'launchpad', name: 'Pump.fun' });
  });

  it('includes the selected token when its enriched category differs from the stored row', () => {
    const token = row('x', 90000, 'Alive', 'Meme');
    const map = categoryMap({ token, rows: [...rows, row('x', 90000, 'Alive', 'Unclassified')], seed: 's' });
    expect(map).toMatchObject({ name: 'Meme', n: 25, rank: 1 });
    expect(map.points.filter((point) => point.self).map((point) => point.mint)).toEqual(['x']);
  });
});

it('POOL-03 preserves the selected pool ladder when a deeper alternative is the only fresh reserve', () => {
  const result = poolDepth({
    token: { launchpad: 'Pump.fun', dex: 'pumpswap', pool: 'main', metrics: metrics(5000) },
    pools: [{ pool: 'alt', dex: 'Orca', main: false, reserveUsd: 90000 }],
    holderUsd: null, seed: 'test',
  });
  expect(result).toMatchObject({ allReserve: 90000, mainReserve: 5000 });
  expect(result.ladder.find(({ usd }) => usd === 1000)).toMatchObject({ share: 0.2, level: 'Medium' });
});
