import { describe, expect, it } from 'vitest';
import { segmentFindings, segmentMoves } from '../server/views/segments.ts';
import type { State, TokenRow } from '../shared/types.ts';

// Synthetic rows, illustrative only: segmentMoves reads mint, sector and launchpad.
const token = (mint: string, launchpad: string) => ({ mint, sector: 'Meme', launchpad }) as unknown as TokenRow;
const plain = (text: string) => text.replace(/[⁠-⁤]/g, '');
const rows = [
  ...Array.from({ length: 10 }, (_, i) => token(`big${i}`, 'Pump.fun')),
  ...Array.from({ length: 5 }, (_, i) => token(`small${i}`, 'Bags')),
  token('tiny0', 'Boop'),
];
const moves: { mint: string; to: State }[] = [
  { mint: 'big0', to: 'Zombie' }, { mint: 'big1', to: 'Declining' },
  { mint: 'small0', to: 'Zombie' }, { mint: 'small1', to: 'Zombie' }, { mint: 'small2', to: 'Alive' },
  { mint: 'tiny0', to: 'Zombie' },
];
const checks = [
  ...['big0', 'big1', 'big2', 'big3', 'big4'].map((mint) => ({ mint, check: 'held' as const })),
  ...['small0', 'small1', 'small2', 'small3'].map((mint) => ({ mint, check: 'reverted' as const })),
  { mint: 'small4', check: 'held' as const }, { mint: 'tiny0', check: 'pending' as const },
];
const segments = segmentMoves(rows, moves, checks, (row) => row.launchpad);
const since = '2026-12-13T21:00:00.000Z';

describe('lifecycle moves by segment', () => {
  it('counts moved tokens of the segment, split by the state reached, and its moves at the next read', () => {
    const bags = segments.find((row) => row.name === 'Bags')!;
    expect(bags).toMatchObject({ tokens: 5, moved: 3, into: { Zombie: 2, Alive: 1 }, outcomes: { held: 1, reverted: 4, onward: 0, pending: 0 }, comparable: true, readable: true });
    expect(segments.find((row) => row.name === 'Boop')).toMatchObject({ comparable: false, readable: false });
  });

  it('names the segment by its share, not by size, with the view as the base', () => {
    const text = segmentFindings(segments, 'launchpad', since, since);
    // Pump.fun has the most tokens and moves; Bags moved and went into Zombie at a higher share.
    expect(plain(text.moved)).toContain('Bags tokens moved most often: 3 of 5 (60%)');
    expect(plain(text.moved)).toContain('against 6 of 16');
    expect(plain(text.zombie)).toContain('Bags sent the largest share of its tokens into Zombie: 2 of 5 (40%)');
    expect(plain(text.held)).toContain('Moves in Bags held least often when read again: 1 of 5 (20%)');
    // Boop's one move into Zombie (1 of 1) is below the token floor and never named.
    expect(Object.values(text).join(' ')).not.toContain('Boop');
  });

  it('says so when nothing moved or no segment is large enough', () => {
    expect(plain(segmentFindings(segmentMoves(rows, [], [], (row) => row.launchpad), 'launchpad', since, since).moved)).toContain('No token in this view moved');
    const thin = segmentMoves(rows.slice(10), moves, [], (row) => row.launchpad).map((row) => ({ ...row, comparable: false }));
    const text = segmentFindings(thin, 'launchpad', since, since);
    expect(plain(text.moved)).toContain('No launchpad has 5 or more tokens');
    expect(plain(text.held)).toContain('Fewer than two launchpads have 5 or more moves read again');
  });
});

describe('one comparable segment', () => {
  it('gives its counts and says there is nothing to compare it with', () => {
    const one = segmentMoves(rows.slice(0, 10), moves, checks, (row) => row.launchpad);
    const text = segmentFindings(one, 'launchpad', since, since);
    expect(plain(text.moved)).toContain('Only Pump.fun has 5 or more tokens in this view, so there is no other launchpad to compare: 2 of 10 (20%) moved');
    expect(text.held).toBe(text.moved);
  });
});

it('COHORT-03 ignores moves outside the view and pending checks in the held-rate base', () => {
  const scoped = segmentMoves(rows, [...moves, { mint: 'outside', to: 'Zombie' }],
    [...checks, { mint: 'big1', check: 'pending' }, { mint: 'outside', check: 'reverted' }], (row) => row.launchpad);
  expect(scoped.find(({ name }) => name === 'Pump.fun')).toMatchObject({
    tokens: 10, moved: 2, outcomes: { held: 5, pending: 1 },
  });
  expect(plain(segmentFindings(scoped, 'launchpad', since, since).held)).toContain('against 6 of 10');
});
