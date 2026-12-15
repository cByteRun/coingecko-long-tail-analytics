import { describe, expect, it } from 'vitest';
import { methodology as m } from '../shared/methodology.ts';
import { plain } from '../shared/marks.ts';
import type { Trade } from '../shared/types.ts';
import { groupOf, stateOutcome, whoTrades } from '../server/lifecycle/strip.ts';

/** Decision strip rules, docs/METHODOLOGY.md#decision-strip. All trades and counts here are synthetic. */
const trade = (wallet: string, kind: 'buy' | 'sell', usd: number, minute = 0): Trade =>
  ({ wallet, kind, usd, at: new Date(Date.UTC(2026, 11, 15, 10, minute)).toISOString(), tx: `${wallet}${minute}${kind}` } as Trade);

describe('whoTrades', () => {
  it('groups a large entry before both sides, by the Golden rule', () => {
    const reserve = 10000;
    expect(groupOf({ bought: m.golden.entryShare * reserve, sold: 0, buys: 1, sells: 0 }, reserve)).toBe('entry');
    expect(groupOf({ bought: m.golden.entryShare * reserve, sold: m.golden.entryShare * reserve, buys: 1, sells: 1 }, reserve)).toBe('twoWay');
    expect(groupOf({ bought: 10, sold: 0, buys: 1, sells: 0 }, reserve)).toBe('buyOnly');
    expect(groupOf({ bought: 0, sold: 10, buys: 0, sells: 1 }, reserve)).toBe('sellOnly');
  });

  it('names the group that made at least strip.leadShare of the volume', () => {
    const trades = [trade('a', 'buy', 60), trade('a', 'sell', 60, 1), trade('b', 'buy', 40, 2), trade('c', 'sell', 40, 3)];
    const who = whoTrades({ trades, reserveUsd: 1e6, complete: true, seed: 's' });
    expect(who.verdict).toBe('Both sides');
    expect(who.groups.find((group) => group.key === 'twoWay')!.share).toBeCloseTo(0.6);
    expect(who.groups.reduce((sum, group) => sum + group.share, 0)).toBeCloseTo(1);
    expect(plain(who.text[0])).toMatch(/60% of the \$200 traded/);
  });

  it('reads Mixed below strip.leadShare and Not read without trades', () => {
    const trades = [trade('a', 'buy', 45), trade('b', 'sell', 35, 1), trade('c', 'buy', 10, 2), trade('c', 'sell', 10, 3)];
    expect(whoTrades({ trades, reserveUsd: 1e6, complete: true, seed: 's' }).verdict).toBe('Mixed');
    const none = whoTrades({ trades: [], reserveUsd: 1e6, complete: false, seed: 's' });
    expect(none.verdict).toBe('Not read');
    expect(none.text).toHaveLength(1);
  });

  it('keeps at most strip.mapWallets wallets for the map, busiest first', () => {
    const trades = Array.from({ length: m.strip.mapWallets + 10 }, (_, index) => trade(`w${index}`, 'buy', index + 1, index % 60));
    const who = whoTrades({ trades, reserveUsd: 1e6, complete: true, seed: 's' });
    expect(who.points).toHaveLength(m.strip.mapWallets);
    expect(who.points[0].boughtUsd).toBe(m.strip.mapWallets + 10);
  });
});

describe('stateOutcome', () => {
  const pairs = [
    { from: 'Zombie' as const, to: 'Zombie' as const, n: 6, since: '2026-12-12T16:00:00.000Z' },
    { from: 'Zombie' as const, to: 'Dormant' as const, n: 41, since: '2026-12-12T15:58:00.000Z' },
    { from: 'Zombie' as const, to: 'Unknown' as const, n: 18, since: null },
    { from: 'Zombie' as const, to: 'Declining' as const, n: 13, since: null },
    { from: 'Alive' as const, to: 'Alive' as const, n: 5, since: null },
  ];

  it('counts tokens of the state by their later state, as k of n', () => {
    const outcome = stateOutcome({ state: 'Zombie', pairs, self: 'Alive', seed: 's' });
    expect(outcome.n).toBe(78);
    expect(outcome.to.Dormant).toBe(41);
    expect(outcome.since).toBe('2026-12-12T15:58:00.000Z');
    expect(plain(outcome.text[0])).toMatch(/6 still read Zombie and 59 read Dormant or Unknown/);
    expect(plain(outcome.text[1])).toMatch(/Alive/);
  });

  it('withholds the count below confirmMin, and says when it was not read', () => {
    const thin = stateOutcome({ state: 'Alive', pairs, self: null, seed: 's' });
    expect(thin.n).toBe(0);
    expect(plain(thin.text[0])).toMatch(/fewer than/);
    expect(plain(stateOutcome({ state: 'Golden', pairs, self: null, seed: 's' }).text[0])).toMatch(/not counted/);
    expect(plain(stateOutcome({ state: 'Zombie', pairs: null, self: null, seed: 's' }).text[0])).toMatch(/next open/);
  });
});
