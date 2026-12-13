import { describe, expect, it } from 'vitest';
import { methodology as m } from '../shared/methodology.ts';
import type { MoveEvent } from '../shared/types.ts';
import { check, say, slot } from '../server/copy/render.ts';
import { currentLead } from '../server/views/now.ts';
import { snapshotDelta } from '../server/views/feed.ts';

/** Synthetic move events for tests only. */
const event = (patch: Partial<MoveEvent>): MoveEvent => ({
  mint: 'm', symbol: 'T', name: 'Token', image: null, from: 'Alive', to: 'Declining', at: '2026-12-13T19:49:00.000Z',
  reason: 'r', detail: 'd', marketCapUsd: null, volume24h: null, poolCreatedAt: null,
  check: 'pending', checkedAt: null, stateNow: 'Declining', isNew: false, ...patch,
});
const at = '2026-12-13T20:04:00.000Z';

describe('Daily Research current read', () => {
  it('leads with outcomes only when enough moves were read again', () => {
    expect(currentLead(0, 0)).toBe('quiet');
    expect(currentLead(5, m.confirmMin - 1)).toBe('top_move');
    expect(currentLead(40, m.confirmMin)).toBe('outcome');
  });

  it('renders every headline and snapshot line within the wording rules', () => {
    const lines = [
      say('NOW_OUTCOME', 'research_now', { read: slot.count(116), hours: slot.count(24), held: slot.count(100), reverted: slot.count(6), onward: slot.count(10) }, 's'),
      say('NOW_TOP_HELD', 'research_now', { from: slot.text('Alive'), to: slot.text('Declining'), held: slot.count(45), read: slot.count(50) }, 's'),
      say('NOW_TOP_MOVE', 'research_now', { from: slot.text('Alive'), to: slot.text('Declining'), count: slot.count(3), hours: slot.count(24), total: slot.count(4) }, 's'),
      say('COV_NOW_THIN', 'research_now', { read: slot.count(2), total: slot.count(4), min: slot.count(m.confirmMin) }, 's'),
      say('NOW_QUIET', 'research_now', { hours: slot.count(24), tokens: slot.count(92) }, 's'),
      say('NOW_SNAPSHOT_QUIET', 'research_now', { at: slot.time(at), previous: slot.time('2026-12-13T19:49:00.000Z') }, 's'),
    ];
    for (const line of lines) {
      expect(line).toBeTruthy();
      expect(check(line!, []).filter((problem) => problem !== 'number not traced to a slot')).toEqual([]);
    }
  });

  it('names the missing day comparison instead of leaving a gap', () => {
    const line = say('NOW_ZOMBIE', 'research_now', { zombies: slot.count(13), tokens: slot.count(92), share: slot.pct(13 / 92) }, 's');
    expect(line).toMatch(/no snapshot a day earlier/);
  });
});

describe('Lifecycle Feed newest snapshot', () => {
  it('counts moves the snapshot recorded and earlier moves it read again for the first time', () => {
    const events = [
      event({ at, isNew: true }),
      event({ mint: 'a', check: 'held', checkedAt: at }),
      event({ mint: 'b', check: 'reverted', checkedAt: at }),
      event({ mint: 'c', check: 'held', checkedAt: '2026-12-13T19:49:00.000Z' }),
    ];
    const delta = snapshotDelta(events, at, '2026-12-13T19:49:00.000Z');
    expect(delta.added).toBe(1);
    expect(delta.reread).toEqual({ held: 1, reverted: 1, onward: 0, pending: 0 });
  });

  it('says the list is unchanged when the snapshot changed nothing', () => {
    const line = say('FEED_SNAPSHOT_QUIET', 'feed_summary', { at: slot.time(at), previous: slot.time('2026-12-13T19:49:00.000Z') }, 's');
    expect(line).toMatch(/no new move/);
  });
});

describe('Current read evidence', () => {
  it('lists one move per outcome kind before repeating a kind', async () => {
    const { pickOutcomes } = await import('../server/views/now.ts');
    const ev = (mint: string, check: 'held' | 'reverted' | 'onward' | 'pending', at: string) => ({ mint, check, at }) as never;
    const rank = { reverted: 0, onward: 1, held: 2, pending: 3 };
    const picked = pickOutcomes([ev('r1', 'reverted', '2026-12-13T20:00:00Z'), ev('r2', 'reverted', '2026-12-13T19:00:00Z'),
      ev('h1', 'held', '2026-12-13T20:30:00Z'), ev('o1', 'onward', '2026-12-13T18:00:00Z'), ev('p1', 'pending', '2026-12-13T21:00:00Z')], rank, 3);
    expect(picked.map((event: { mint: string }) => event.mint)).toEqual(['r1', 'o1', 'h1']);
  });
});
