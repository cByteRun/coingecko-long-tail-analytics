import { describe, expect, it } from 'vitest';
import { liquidityFlow } from '../server/lifecycle/liquidity.ts';
import { probeExit } from '../server/exit.ts';
import { watchlistRead } from '../shared/watchlist.ts';
import type { LiquidityFlow, Metrics, State } from '../shared/types.ts';

const token = (mint: string, state: State = 'Alive', reserve = 50000, liquidity?: LiquidityFlow) =>
  ({ mint, symbol: 'DUP', state, probe: probeExit(reserve), liquidity });

describe('WALLET-02 saved exposure', () => {
  it('joins by distinct saved mint and counts missing mints outside the matched sample', () => {
    const observed = token('a');
    const result = watchlistRead(['a', 'a', 'missing'], [token('b', 'Zombie'), observed, observed]);
    expect(result).toMatchObject({ total: 2, missing: 1, rows: [observed], flagged: new Set() });
  });

  it('flags each risk category independently and counts overlapping risks once', () => {
    const asOf = new Date('2026-12-15T12:00Z');
    const reading = (reserveUsd: number, priceUsd: number) =>
      ({ pool: 'P', dex: 'pumpswap', metrics: { reserveUsd, priceUsd } as Metrics });
    const previous = { ...reading(50000, 1), asOf: new Date('2026-12-15T06:00Z') };
    const outflow = liquidityFlow(reading(25000, 0.25), previous, asOf, 'test');
    const removal = liquidityFlow(reading(50000, 4), previous, asOf, 'test');
    expect(outflow).toMatchObject({ level: 'Outflow', lp: null });
    expect(removal).toMatchObject({ level: 'Steady', lp: 'removed' });
    const rows = [
      token('z', 'Zombie'), token('d', 'Declining'), token('sleep', 'Dormant'),
      token('thin', 'Alive', 1000), token('out', 'Alive', 25000, outflow),
      token('lp', 'Alive', 50000, removal), token('combined', 'Zombie', 1000, removal),
    ];
    expect(watchlistRead(rows.map(({ mint }) => mint), rows).flagged).toEqual(new Set(rows.map(({ mint }) => mint)));
  });

  it('keeps unread evidence out of the risk count and preserves order within each risk group', () => {
    const rows = [token('a'), token('z', 'Zombie'), token('unknown', 'Unknown', 0), token('d', 'Declining'), token('b')];
    const result = watchlistRead(rows.map(({ mint }) => mint), rows);
    expect([...result.flagged]).toEqual(['z', 'd']);
    expect(result.rows.map(({ mint }) => mint)).toEqual(['z', 'd', 'a', 'unknown', 'b']);
  });
});

it('WALLET-02 recomputes flags after a newer snapshot and keeps missing mints in saved coverage', () => {
  const saved = ['recovered', 'vanished', 'newly-thin'];
  const before = watchlistRead(saved, [token('recovered', 'Zombie'), token('vanished', 'Zombie')]);
  const after = watchlistRead(saved, [token('recovered', 'Alive'), token('newly-thin', 'Alive', 1000)]);
  expect(before.flagged).toEqual(new Set(['recovered', 'vanished']));
  expect(after).toMatchObject({ total: 3, missing: 1, flagged: new Set(['newly-thin']) });
  expect(after.rows.map(({ mint }) => mint)).toEqual(['newly-thin', 'recovered']);
});
