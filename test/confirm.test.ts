import { describe, expect, it } from 'vitest';
import { methodology as m } from '../shared/methodology.ts';
import { byMove, moveCheck, tally } from '../server/lifecycle/confirm.ts';
import { confirmation } from '../server/views/confirm.ts';

/** Move confirmation, docs/METHODOLOGY.md#move-confirmation. Synthetic inputs. */

describe('moveCheck', () => {
  it('holds when the next observation keeps the new state', () => expect(moveCheck('Alive', 'Zombie', 'Zombie')).toBe('held'));
  it('reverts when the next observation is back in the state the move left', () => expect(moveCheck('Alive', 'Declining', 'Alive')).toBe('reverted'));
  it('moves on to a third state', () => expect(moveCheck('Alive', 'Declining', 'Dormant')).toBe('onward'));
  it('stays pending without a later reading or when it is Unknown', () => {
    expect(moveCheck('Alive', 'Zombie', null)).toBe('pending');
    expect(moveCheck('Alive', 'Zombie', 'Unknown')).toBe('pending');
  });
});

describe('confirmation', () => {
  const checks = [
    ...Array.from({ length: m.confirmMin }, (_, i) => ({ from: 'Alive' as const, to: 'Declining' as const, check: i < 3 ? 'held' as const : 'reverted' as const })),
    ...Array.from({ length: m.confirmMin }, () => ({ from: 'Alive' as const, to: 'Zombie' as const, check: 'held' as const })),
    { from: 'Zombie' as const, to: 'Dormant' as const, check: 'pending' as const },
  ];
  const result = confirmation(checks, new Date('2026-12-13T00:00:00Z'), 's', 'trending')!;
  it('tallies every move once', () => {
    expect(tally(checks.map((c) => c.check))).toEqual({ held: 3 + m.confirmMin, reverted: m.confirmMin - 3, onward: 0, pending: 1 });
    expect(result.byMove.reduce((sum, row) => sum + row.held + row.reverted + row.onward + row.pending, 0)).toBe(checks.length);
  });
  it('names the least stable move with enough moves read again', () => {
    expect(result.text[1]).toMatch(/Alive.*→.*Declining.*least stable.*CoinGecko trending tokens.*3.*of.*10.*held/);
    expect(result.text[0]).toMatch(/moves of .*CoinGecko trending tokens/);
  });
  it('does not name a move with fewer than confirmMin moves read again', () => {
    const few = confirmation(checks.slice(0, m.confirmMin - 1), new Date(), 's', 'trending')!;
    expect(few.text.some((line) => line.includes('least stable'))).toBe(false);
  });
  it('reports moves without a later reading as a caveat', () => expect(result.text.at(-1)).toMatch(/1.*no later reading/));
  it('groups by move type, most frequent first', () => expect(byMove(checks).map((row) => `${row.from}>${row.to}`)).toEqual(['Alive>Declining', 'Alive>Zombie', 'Zombie>Dormant']));
});

it('HIST-01 keeps the same held rate when pending moves are added to the same move type', () => {
  const read = Array.from({ length: m.confirmMin }, (_, index) => ({
    from: 'Alive' as const, to: 'Declining' as const, check: index === 0 ? 'held' as const : 'onward' as const,
  }));
  const pending = { from: 'Alive' as const, to: 'Declining' as const, check: 'pending' as const };
  const compare = (checks: Parameters<typeof confirmation>[0]) => confirmation(checks, new Date('2026-12-13'), 'test', 'trending')!;
  const prior = compare(read);
  const more = compare([...read, pending, pending, pending]);
  expect(more.byMove[0]).toMatchObject({ held: 1, onward: m.confirmMin - 1, pending: 3 });
  expect(more.text[1]).toBe(prior.text[1]);
});
