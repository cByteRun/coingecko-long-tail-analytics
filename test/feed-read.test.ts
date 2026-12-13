import { describe, expect, it } from 'vitest';
import { sinceRead } from '../server/views/feed.ts';
import type { MoveEvent, MoveOutcome, State } from '../shared/types.ts';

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
