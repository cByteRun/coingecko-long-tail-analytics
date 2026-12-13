import { describe, expect, it } from 'vitest';
import { pinOf } from '../server/views/autopsy.ts';
import type { State, Transition } from '../shared/types.ts';

// Synthetic moves, illustrative only.
const move = (from: State, to: State, at: string): Transition => ({
  mint: 'm', symbol: 'TEST', name: 'Test', image: null, from, to, at, reason: '', detail: '', marketCapUsd: null, volume24h: null, poolCreatedAt: null,
});
const plain = (lines: string[]) => lines.join(' ').replace(/[⁠-⁤]/g, '');
const s1 = { id: 1, asOf: new Date('2026-12-13T20:00:00Z') };
const s2 = { id: 2, asOf: new Date('2026-12-13T20:15:00Z') };
const first = move('Alive', 'Declining', '2026-12-13T19:45:00Z');
const second = move('Declining', 'Reviving', '2026-12-13T20:15:00Z');

describe('pinned findings', () => {
  it('returns nothing without a snapshot or a move', () => {
    expect(pinOf({ moveAt: null, snapshot: s1, latest: s1, moves: [first], later: [], seed: 's' })).toBeNull();
  });

  it('says the newest snapshot has nothing after the move', () => {
    const pin = pinOf({ moveAt: first.at, snapshot: s1, latest: s1, moves: [first], later: [], seed: 's' })!;
    expect(pin.current).toBe(true);
    expect(plain(pin.text)).toMatch(/newest snapshot, and no move was recorded after it/);
  });

  it('says an older snapshot held through the newest', () => {
    const pin = pinOf({ moveAt: first.at, snapshot: s1, latest: s2, moves: [first], later: [], seed: 's' })!;
    expect(pin.current).toBe(true);
    expect(plain(pin.text)).toMatch(/No move was recorded after it through the 2026-12-13 20:15 UTC snapshot/);
  });

  it('names the last move recorded after the pinned one, in a newer snapshot or the same window', () => {
    const later = pinOf({ moveAt: first.at, snapshot: s1, latest: s2, moves: [first], later: [second], seed: 's' })!;
    const same = pinOf({ moveAt: first.at, snapshot: s2, latest: s2, moves: [second, first], later: [], seed: 's' })!;
    for (const pin of [later, same]) {
      expect(pin.current).toBe(false);
      expect(pin.move?.at).toBe(first.at);
      expect(plain(pin.text)).toMatch(/the last, Declining → Reviving, at 2026-12-13 20:15 UTC/);
    }
  });

  it('says when the named move is not in the stored history', () => {
    const pin = pinOf({ moveAt: '2026-12-13T10:00:00Z', snapshot: s1, latest: s1, moves: [first], later: [], seed: 's' })!;
    expect(pin.move).toBeNull();
    expect(plain(pin.text)).toMatch(/not in this token's stored history/);
  });
});
