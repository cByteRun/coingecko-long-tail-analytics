import { beforeEach, describe, expect, it, vi } from 'vitest';
import { methodology as m } from '../shared/methodology.ts';
import type { Metrics } from '../shared/types.ts';

const calls = vi.hoisted(() => ({ holders: 0, pages: 0, growth: 0 }));
const at = new Date('2026-12-28T12:00:00.000Z');
vi.mock('../server/coingecko.ts', async (original) => ({
  ...await original<typeof import('../server/coingecko.ts')>(),
  sourceMode: () => 'pro',
  cg: async (path: string) => {
    if (path.endsWith('/holders_chart')) {
      calls.holders++;
      const now = at.getTime();
      return { data: { attributes: { token_holders_list: [[new Date(now - 7 * 3600000).toISOString(), 1000], [new Date(now).toISOString(), 1000 * (1 + calls.growth)]] } } };
    }
    calls.pages++;
    return { data: [], meta: { next_cursor: 'more' } };
  },
}));
const { readGolden } = await import('../server/golden-read.ts');

// Synthetic candidates, illustrative only: each passes the checks that need no trades.
const candidates = Array.from({ length: 50 }, (_, index) => ({
  mint: `mint${index}`, pool: `pool${index}`, score: 0, previous: null,
  metrics: { reserveUsd: 100000, volume: { h24: 1000 - index }, trades: { h24: 5000 } } as unknown as Metrics,
}));

describe('Golden reads', () => {
  beforeEach(() => { calls.holders = 0; calls.pages = 0; });

  it('reads no trades for a token whose holders did not grow enough, and leaves its checks unread', async () => {
    calls.growth = m.golden.holderGrowth / 2;
    const { evidence, reads } = await readGolden(candidates, at);
    expect(reads).toBe(m.golden.candidates);
    expect(calls).toMatchObject({ holders: m.golden.candidates, pages: 0 });
    expect(evidence.get('mint0')).toMatchObject({ complete: false, trades: 0 });
  });

  it('stops at the page limit of the snapshot and marks those reads incomplete', async () => {
    calls.growth = m.golden.holderGrowth * 2;
    const { evidence } = await readGolden(candidates, at);
    expect(calls.pages).toBe(m.golden.pagesTotal);
    expect([...evidence.values()].every((item) => !item.complete)).toBe(true);
  });
});
