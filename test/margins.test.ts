import { describe, expect, it } from 'vitest';
import { methodology as m } from '../shared/methodology.ts';
import type { Metrics } from '../shared/types.ts';
import { stateMargins } from '../server/lifecycle/margins.ts';

/** Margins to the next state, docs/METHODOLOGY.md#margins-to-the-next-state. Synthetic, illustrative metrics. */
const plain = (lines: string[]) => lines.join(' ').replace(/[⁠-⁤]/g, '');
const metrics = (h6: number, h24: number, over: Partial<Metrics> = {}): Metrics => ({
  priceUsd: 1, pricePath: [], priceChange24h: 0, marketCapUsd: 1, fdvUsd: 1, reserveUsd: 100000,
  volume: { m5: 0, h1: 0, h6, h24 }, trades: { h1: 1, h6: 10, h24: 100 }, buys24h: 50, sells24h: 50,
  wallets: { h1: 5, h6: 30, h24: 50 }, buyers24h: 20, sellers24h: 20, ...over,
});

describe('stateMargins', () => {
  it('names the rule with the least room for Alive', () => {
    // 6h rate = 0.6 of the 24h rate: room (0.6 - 0.5) / 0.5 = 20%; reserve 10% under its high: room (0.3 - 0.1) / 0.3 = 67%.
    const result = stateMargins({ state: 'Alive', metrics: metrics(6 * 0.6, 24, { reserveUsd: 90000 }), score: 0, reserveHigh: 100000, seed: 's' });
    const decay = result.rows.find((row) => row.key === 'decay')!;
    expect(decay.nearest).toBe(true);
    expect(decay.room).toBeCloseTo((0.6 - m.declineRate) / m.declineRate);
    expect(plain(result.text)).toMatch(/Nearest rule to leaving Alive: 6h rate ÷ 24h rate, at 0\.60× against a cutoff of 0\.50×, 20% of the cutoff away/);
  });

  it('reads negative room past the recovery cutoff for Declining', () => {
    const result = stateMargins({ state: 'Declining', metrics: metrics(6 * 0.5, 24), score: 0, reserveHigh: null, seed: 's' });
    expect(result.rows.find((row) => row.key === 'recover')!.room).toBeCloseTo((0.5 - m.declineHoldRate) / m.declineHoldRate);
    expect(plain(result.text)).toMatch(/Leaving Declining needs 6h rate ÷ 24h rate above 0\.75×; it reads 0\.50×/);
  });

  it('for Reviving names an entry condition, and a Zombie signal on its own line', () => {
    const result = stateMargins({ state: 'Reviving', metrics: metrics(60, 64), score: m.zombieScore - 1, reserveHigh: null, seed: 's' });
    expect(result.rows.find((row) => row.nearest)!.key).toMatch(/rise|wallets/);
    expect(plain(result.text)).toMatch(/One more Zombie signal would read Zombie/);
  });

  it('measures nothing for states without a cutoff', () => {
    expect(stateMargins({ state: 'Zombie', metrics: metrics(1, 1), score: 4, reserveHigh: null, seed: 's' }).rows).toEqual([]);
  });
});

it('STATE-03 reports an already-crossed decay threshold while the stored state is still Alive', () => {
  const result = stateMargins({ state: 'Alive', metrics: metrics(2.4, 24), score: 0, reserveHigh: null, seed: 'test' });
  expect(result.rows.find(({ key }) => key === 'decay')).toMatchObject({ nearest: true, past: true });
  expect(result.rows.find(({ key }) => key === 'decay')!.room).toBeCloseTo(-0.2);
});
