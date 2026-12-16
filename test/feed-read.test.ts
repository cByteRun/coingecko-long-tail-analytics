import { describe, expect, it } from 'vitest';
import { sinceRead } from '../server/views/feed.ts';
import { feedMoveEvidence } from '../server/store.ts';
import type { Metrics, MoveEvent, MoveOutcome, State } from '../shared/types.ts';

// Synthetic events, illustrative only.
const event = (mint: string, at: string, check: MoveOutcome, checkedAt: string | null, from: State = 'Alive', to: State = 'Declining'): MoveEvent => ({
  mint, symbol: mint, name: mint, image: null, from, to, at, reason: '', detail: '', marketCapUsd: null, volume24h: null, poolCreatedAt: null,
  check, checkedAt, stateNow: to, isNew: false,
});
const plain = (text: string | null) => (text ?? '').replace(/[⁠-⁤]/g, '');
const windowStart = '2026-12-12T21:00:00.000Z';
const at = '2026-12-13T21:00:00.000Z';
const read = '2026-12-13T20:30:00.000Z';
const events = [
  event('new', '2026-12-13T20:45:00.000Z', 'held', '2026-12-13T21:00:00.000Z'),
  event('outcome', '2026-12-13T20:15:00.000Z', 'reverted', '2026-12-13T20:45:00.000Z'),
  event('old', '2026-12-13T19:00:00.000Z', 'held', '2026-12-13T19:15:00.000Z'),
  event('pending', '2026-12-13T20:00:00.000Z', 'pending', null),
];

describe('Lifecycle Feed since the last read', () => {
  it('marks moves recorded after the read and moves first read again after it', () => {
    const result = sinceRead(events, read, windowStart, at, 24, 's');
    expect(result.added).toBe(1);
    expect(result.outcomes).toEqual({ held: 0, reverted: 1, onward: 0, pending: 0 });
    expect(result.items.map((item) => `${item.mint}:${item.sinceRead}`)).toEqual(['new:move', 'outcome:outcome']);
    expect(result.marked.filter((item) => !item.sinceRead).map((item) => item.mint)).toEqual(['old', 'pending']);
    expect(plain(result.text)).toMatch(/Since your last read at 2026-12-13 20:30 UTC: 1 new moves, and 1 earlier moves read again/);
  });

  it('counts from the window start when the read is older than the window', () => {
    const result = sinceRead(events, '2026-12-10T00:00:00.000Z', windowStart, at, 24, 's');
    expect(result.older).toBe(true);
    expect(result.from).toBe(windowStart);
    expect(result.added).toBe(4);
    expect(plain(result.text)).toMatch(/older than the 24h window/);
  });

  it('says nothing is new, or that the newest snapshot was already read', () => {
    expect(plain(sinceRead(events.slice(2), read, windowStart, at, 24, 's').text)).toMatch(/Nothing new since your last read/);
    expect(plain(sinceRead(events, at, windowStart, at, 24, 's').text)).toMatch(/You have read the newest snapshot/);
  });
});

const poolRead = (pool?: string): Metrics => ({
  pool, priceUsd: null, pricePath: [], priceChange24h: null, marketCapUsd: null, fdvUsd: null,
  reserveUsd: 1_000, volume: { m5: null, h1: null, h6: null, h24: 4_000 },
  trades: { h1: null, h6: null, h24: null }, buys24h: null, sells24h: null,
  wallets: { h1: null, h6: null, h24: 60 }, buyers24h: null, sellers24h: null,
});

describe('Feed evidence at a recorded move', () => {
  it('pairs rolling activity and reserve only for the same pool', () => {
    const previous = { ...poolRead('A'), reserveUsd: 2_000 };
    expect(feedMoveEvidence(previous, poolRead('A'), read, []).measures).toEqual([
      { key: 'reserve', before: 2_000, at: 1_000 },
      { key: 'wallets', before: 60, at: 60 },
      { key: 'turnover', before: 2, at: 4 },
    ]);
  });

  it('keeps older unidentified pools and pool switches out of the comparison', () => {
    for (const [previous, comparison] of [[poolRead(), 'unavailable'], [poolRead('B'), 'pool-changed']] as const) {
      const evidence = feedMoveEvidence(previous, poolRead('A'), read, []);
      expect(evidence.comparison).toBe(comparison);
      expect(evidence.measures.every(({ before }) => before === null)).toBe(true);
      expect(evidence.pool).toBe('A');
    }
  });

  it('leaves turnover blank for a zero reserve and preserves zero observed wallets', () => {
    const metrics = { ...poolRead('A'), reserveUsd: 0, wallets: { h1: null, h6: null, h24: 0 } };
    const evidence = feedMoveEvidence(null, metrics, null, []);
    expect(evidence.measures.find(({ key }) => key === 'turnover')?.at).toBeNull();
    expect(evidence.measures.find(({ key }) => key === 'wallets')?.at).toBe(0);
  });

  it('shows stored large entries only from a complete Golden read', () => {
    const golden: NonNullable<Metrics['golden']> = {
      read: 'hold', readAt: at, from: read, to: at, setupAt: read, trades: 10, complete: true,
      flow1h: null, flow6h: null, holders: null, holderChange: null,
      entries: [
        { wallet: 'one', boughtUsd: 100, soldUsd: 10, entryShare: 0.1 },
        { wallet: 'two', boughtUsd: 100, soldUsd: 50, entryShare: 0.1 },
      ],
    };
    expect(feedMoveEvidence(null, { ...poolRead('A'), golden }, null, []).largeEntries)
      .toEqual({ held: 1, of: 2, setupAt: read, through: at });
    expect(feedMoveEvidence(null, { ...poolRead('A'), golden: { ...golden, complete: false } }, null, []).largeEntries)
      .toBeNull();
  });
});
