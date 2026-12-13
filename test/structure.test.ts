import { describe, expect, it } from 'vitest';
import { methodology as m } from '../shared/methodology.ts';
import type { Metrics, Trade } from '../shared/types.ts';
import { tradingStructure, windowStats } from '../server/lifecycle/structure.ts';

/** Trading structure, docs/METHODOLOGY.md#trading-structure. Synthetic, illustrative metrics and trades. */
const plain = (lines: string[]) => lines.join(' ').replace(/[⁠-⁤]/g, '');
const metrics = (over: Partial<Metrics> = {}): Metrics => ({
  priceUsd: 1, pricePath: [], priceChange24h: 0, marketCapUsd: 1e6, fdvUsd: 1e6, reserveUsd: 100000,
  volume: { m5: 0, h1: 1000, h6: 6000, h24: 200000 }, trades: { h1: 10, h6: 60, h24: 1000 },
  buys24h: 500, sells24h: 500, wallets: { h1: 20, h6: 120, h24: 400 }, buyers24h: 200, sellers24h: 200, ...over,
});
const t0 = Date.parse('2026-12-13T10:00:00Z');
const trade = (minute: number, wallet: string, kind: 'buy' | 'sell', usd: number): Trade =>
  ({ at: new Date(t0 + minute * 60000).toISOString(), wallet, kind, usd, tx: `tx${minute}${wallet}` });

describe('pool structure Before / At move / Now', () => {
  it('names a change at its cutoff and not one step below', () => {
    const before = metrics();
    const at = metrics({ trades: { h1: 10, h6: 60, h24: 1000 * (1 + m.structure.changeMin) } }); // trades per wallet +changeMin
    const result = tradingStructure({ before, at, now: at, moveAt: null, trades: [], seed: 's' });
    const perWallet = result.rows.find((row) => row.key === 'perWallet')!;
    expect(perWallet.changed).toBe(true);
    expect(plain(result.text)).toMatch(/At the move, trades per wallet, 24h went from 2\.5 to 3\.1/);
    const below = tradingStructure({ before, at: metrics({ trades: { h1: 10, h6: 60, h24: 1000 * (1 + m.structure.changeMin * 0.9) } }), now: at, moveAt: null, trades: [], seed: 's' });
    expect(below.rows.find((row) => row.key === 'perWallet')!.changed).toBe(false);
  });

  it('says nothing changed when every measure stays within changeMin', () => {
    const result = tradingStructure({ before: metrics(), at: metrics(), now: metrics(), moveAt: null, trades: [], seed: 's' });
    expect(plain(result.text)).toMatch(/No pool structure measure changed/);
  });

  it('leaves out missing inputs instead of reading them as zero', () => {
    const result = tradingStructure({ before: null, at: null, now: metrics({ buyers24h: null }), moveAt: null, trades: [], seed: 's' });
    expect(result.rows.find((row) => row.key === 'buyers')!.now).toBe('—');
    expect(result.rows.every((row) => row.before === null && !row.changed)).toBe(true);
  });

  it('names a main pool change first and never claims one without stored pools', () => {
    const changed = tradingStructure({ before: metrics(), at: metrics(), now: metrics(), moveAt: null, trades: [], seed: 's',
      pools: { before: 'PoolAAAAxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx1111', at: 'PoolBBBBxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx2222', now: 'PoolBBBBxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx2222' } });
    expect(changed.pool?.changed).toBe(true);
    expect(plain(changed.text.slice(0, 1))).toMatch(/main pool changed between the readings, from Pool…1111 to Pool…2222/);
    const unknown = tradingStructure({ before: metrics(), at: metrics(), now: metrics(), moveAt: null, trades: [], seed: 's', pools: { before: null, at: null, now: 'PoolB' } });
    expect(unknown.pool?.changed).toBe(false);
  });
});

describe('trade sample', () => {
  // 30 trades before the move by two wallets trading both ways; 30 after, mostly one wallet buying repeatedly.
  const before = Array.from({ length: 30 }, (_, i) => trade(i, i % 2 ? 'A' : 'B', i % 3 ? 'buy' : 'sell', 100));
  const after = Array.from({ length: 30 }, (_, i) => trade(100 + i, i < 24 ? 'C' : `D${i}`, 'buy', 100));
  const moveAt = new Date(t0 + 60 * 60000).toISOString();

  it('splits at the move and compares when both sides hold compareMinTrades trades', () => {
    // The synthetic sample is small: lower the comparison floor to its size for this test only.
    const floor = m.structure.compareMinTrades;
    (m.structure as { compareMinTrades: number }).compareMinTrades = m.structure.windowMinTrades;
    const result = tradingStructure({ before: metrics(), at: metrics(), now: metrics(), moveAt, trades: [...after, ...before], seed: 's' });
    (m.structure as { compareMinTrades: number }).compareMinTrades = floor;
    expect(result.sample.coverage).toBe('split');
    expect(result.sample.comparable).toBe(true);
    expect(plain([result.brief ?? ''])).toMatch(/in \d+ trades before it to .* in \d+ trades after it/);
    const [b, a] = result.sample.windows;
    expect([b.label, a.label]).toEqual(['Before move', 'After move']);
    expect(b.twoSidedWallets).toBe(2);
    expect(b.twoSidedShare).toBe(1);
    expect(a.oneWayWallets).toBe(1);
    expect(a.oneWayShare).toBeCloseTo(24 / 30);
    // The busiest wallet is also the one-way repeat wallet: its trade is shown once.
    expect(a.examples.map((e) => e.kind)).toEqual(['Busiest wallet']);
    expect(plain(result.text)).toMatch(/One-way repeat wallets, at least 5 trades all on one side: 1 in the after move window/);
    expect(plain(result.text)).not.toMatch(/split order|market mak|arbitrage|manipulat/i);
  });

  it('does not compare the busiest wallets when one side is under compareMinTrades', () => {
    const result = tradingStructure({ before: metrics(), at: metrics(), now: metrics(), moveAt, trades: [...after, ...before], seed: 's' });
    expect(result.sample.coverage).toBe('thin');
    expect(result.sample.comparable).toBe(false);
    expect(result.sample.windows.map((w) => w.label)).toEqual(['Sample']);
    expect(result.sample.sides).toEqual({ before: before.length, after: after.length });
    expect(plain([result.brief ?? ''])).toMatch(/so who traded is not compared around the move/);
    expect(result.material).toBeNull();
  });

  it('reads one window and says so when the sample starts after the move', () => {
    const result = tradingStructure({ before: metrics(), at: metrics(), now: metrics(), moveAt, trades: [...after, ...before.slice(0, m.structure.windowMinTrades - 1)], seed: 's' });
    expect(result.sample.coverage).toBe('after');
    expect(result.sample.windows.map((w) => w.label)).toEqual(['Sample']);
    expect(plain(result.text)).toMatch(/so it describes trading now/);
  });

  it('counts a one-way wallet only at oneWayTrades trades', () => {
    const short = Array.from({ length: m.structure.oneWayTrades - 1 }, (_, i) => trade(i, 'E', 'sell', 10));
    expect(windowStats('Sample', short)!.oneWayWallets).toBe(0);
    expect(windowStats('Sample', [...short, trade(9, 'E', 'sell', 10)])!.oneWayWallets).toBe(1);
    expect(windowStats('Sample', [])).toBeNull();
  });
});

describe('Trading structure coverage note', () => {
  it('says the measures show the snapshot alone when no move is recorded', () => {
    const result = tradingStructure({ before: null, at: null, now: metrics(), moveAt: null, trades: [], seed: 's', state: 'Zombie', asOf: '2026-12-13T20:19:00Z' });
    expect(plain([result.note ?? ''])).toMatch(/No recorded move into Zombie/);
  });

  it('adds no note when a move is recorded', () => {
    const result = tradingStructure({ before: metrics(), at: metrics(), now: metrics(), moveAt: '2026-12-13T10:00:00Z', trades: [], seed: 's', state: undefined, asOf: null });
    expect(result.note).toBeNull();
  });
});
