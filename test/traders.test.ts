import { describe, expect, it } from 'vitest';
import { methodology } from '../shared/methodology.ts';
import { isAccumulation, walletSides } from '../shared/participants.ts';
import { plain } from '../shared/marks.ts';
import { topTraders } from '../server/lifecycle/traders.ts';
import type { Trade } from '../shared/types.ts';

const trade = (wallet: string, kind: 'buy' | 'sell', usd: number, minute: number): Trade =>
  ({ wallet, kind, usd, at: new Date(Date.UTC(2026, 11, 14, 10, minute)).toISOString(), tx: `${wallet}${minute}` });

describe('topTraders', () => {
  const trades = [trade('A', 'buy', 500, 0), trade('A', 'sell', 495, 1), trade('B', 'buy', 900, 2), trade('C', 'sell', 300, 3)];

  it('ranks wallets by window volume and marks the side of each', () => {
    const read = topTraders({ trades, holders: [{ address: 'B', rank: 3, percentage: '2.5', value: '1200' }], read: { source: 'window', complete: true }, seed: 's' });
    expect(read.rows.map((row) => [row.wallet, row.side])).toEqual([['A', 'even'], ['B', 'buy'], ['C', 'sell']]);
    expect(read.rows[1].holder).toEqual({ rank: 3, label: null, percentage: 2.5, valueUsd: 1200 });
    expect(read.window?.complete).toBe(true);
    const text = read.text.map(plain).join(' ');
    expect(text).toContain('1 bought more than they sold');
    expect(text).toContain('1 of the 3 are among the ten largest holders');
    expect(text).not.toContain('sample');
  });

  it('names a sample and an unread holder list', () => {
    const read = topTraders({ trades, holders: null, read: { source: 'sample', complete: false }, seed: 's' });
    expect(read.holdersRead).toBe(false);
    expect(read.text.map(plain).join(' ')).toContain('are a sample');
    expect(read.text.map(plain).join(' ')).not.toContain('largest holders');
  });

  it('measures listed wallet shares against the full trade window before truncating the ranking', () => {
    const all = Array.from({ length: methodology.traders.rows + 2 }, (_, index) =>
      trade(`W${index}`, 'buy', 100 + index, index)).reverse();
    const read = topTraders({ trades: all, holders: null, read: { source: 'window', complete: true }, seed: 's' });
    const fullVolume = all.reduce((total, swap) => total + swap.usd, 0);
    const listedVolume = all.slice(0, methodology.traders.rows).reduce((total, swap) => total + swap.usd, 0);
    expect(read.window).toMatchObject({ volumeUsd: fullVolume, trades: all.length, wallets: all.length });
    expect(read.rows[0].share).toBeCloseTo(all[0].usd / fullVolume);
    expect(read.rows.reduce((total, row) => total + row.share!, 0)).toBeCloseTo(listedVolume / fullVolume);
    expect(read.window!.from).toBe(all.at(-1)!.at);
    expect(read.window!.to).toBe(all[0].at);
  });

  it('preserves missing holder values separately from reported zero', () => {
    const read = topTraders({ trades, holders: [
      { address: 'A', rank: 1, percentage: null, value: null },
      { address: 'B', rank: 2, percentage: '0', value: '0' },
    ], read: { source: 'window', complete: true }, seed: 's' });
    expect(read.rows[0].holder).toEqual({ rank: 1, label: null, percentage: null, valueUsd: null });
    expect(read.rows[1].holder).toEqual({ rank: 2, label: null, percentage: 0, valueUsd: 0 });
  });

  it('keeps at most traders.rows wallets and says when no trade was read', () => {
    const many = Array.from({ length: 20 }, (_, i) => trade(`W${i}`, 'buy', 100 + i, i));
    expect(topTraders({ trades: many, holders: null, read: null, seed: 's' }).rows).toHaveLength(methodology.traders.rows);
    expect(topTraders({ trades: [], holders: null, read: null, seed: 's' }).rows).toEqual([]);
  });
});

describe('isAccumulation', () => {
  const metrics = (wallets: number, buyers: number, sellers: number) => ({ wallets: { h1: null, h6: null, h24: wallets }, buyers24h: buyers, sellers24h: sellers });

  it('needs an active state, enough wallets and mostly bought-only wallets', () => {
    // 1,000 wallets: 700 bought only, 100 both, 200 sold only.
    expect(isAccumulation({ state: 'Alive', metrics: metrics(1000, 800, 300) })).toBe(true);
    expect(isAccumulation({ state: 'Zombie', metrics: metrics(1000, 800, 300) })).toBe(false);
    expect(isAccumulation({ state: 'Alive', metrics: metrics(50, 40, 15) })).toBe(false);
    // 500 bought only, 400 sold only: fewer than twice as many.
    expect(isAccumulation({ state: 'Golden', metrics: metrics(1000, 600, 500) })).toBe(false);
    expect(isAccumulation({ state: 'Alive', metrics: { ...metrics(1000, 800, 300), sellers24h: null } })).toBe(false);
  });
});


describe('TRADE-01 wallet-side arithmetic', () => {
  const input = (wallets: number | null, buyers: number | null, sellers: number | null) =>
    ({ wallets: { h1: null, h6: null, h24: wallets }, buyers24h: buyers, sellers24h: sellers });

  it('conserves unique wallets across the three disjoint sides', () => {
    const sides = walletSides(input(100, 70, 60))!;
    expect(sides.counts).toEqual({ buyOnly: 40, both: 30, sellOnly: 30 });
    expect(sides.buyOnly + sides.both + sides.sellOnly).toBeCloseTo(1);
  });

  it('clamps reported overlap without inventing missing participants', () => {
    expect(walletSides(input(100, 30, 40))!.counts).toEqual({ buyOnly: 30, both: 0, sellOnly: 40 });
    expect(walletSides(input(100, 110, 110))!.both).toBe(1);
  });

  it('returns no proportions when the wallet denominator or either side is unread', () => {
    for (const metrics of [input(null, 0, 0), input(0, 0, 0), input(100, null, 60), input(100, 70, null)]) {
      expect(walletSides(metrics)).toBeNull();
    }
    expect(walletSides(input(100, 100, 0))!.counts).toEqual({ buyOnly: 100, both: 0, sellOnly: 0 });
  });
});

it('TRADE-01 rejects apparent buying pressure when most buyers also sold', () => {
  const metrics = { wallets: { h24: 200, h6: null, h1: null }, buyers24h: 180, sellers24h: 170 };
  expect(walletSides(metrics)?.counts).toEqual({ both: 150, buyOnly: 30, sellOnly: 20 });
  expect(isAccumulation({ state: 'Alive', metrics })).toBe(false);
  expect(isAccumulation({ state: 'Alive', metrics: { ...metrics, sellers24h: 40 } })).toBe(true);
});

it('TRADE-02 aggregates opposing swaps before ranking', () => {
  const swaps = [trade('A', 'buy', 600, 0), trade('B', 'sell', 1000, 1), trade('A', 'sell', 550, 2)];
  const read = topTraders({ trades: swaps, holders: null, read: { source: 'window', complete: true }, seed: 'test' });
  expect(read.window).toMatchObject({ trades: 3, wallets: 2, volumeUsd: 2150 });
  expect(read.rows.map(({ wallet, netUsd }) => [wallet, netUsd])).toEqual([['A', 50], ['B', -1000]]);
  expect(read.rows[0].share).toBeCloseTo(1150 / 2150);
});
