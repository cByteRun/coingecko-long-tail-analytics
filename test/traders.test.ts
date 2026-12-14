import { describe, expect, it } from 'vitest';
import { methodology } from '../shared/methodology.ts';
import { isAccumulation } from '../shared/participants.ts';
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
