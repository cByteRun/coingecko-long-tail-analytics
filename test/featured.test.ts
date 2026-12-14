import { describe, expect, it } from 'vitest';
import { featuredMove } from '../server/views/pulse.ts';
import type { State } from '../shared/types.ts';

// Synthetic moves, illustrative only.
const move = (mint: string, to: State, at: string) => ({ mint, to, at });
const reserve = new Map([['flip', 50000], ['deep', 400000], ['thin', 2700], ['zombie', 9000]]);

describe('featured move on Market Pulse', () => {
  it('passes over a token that flips between states for one whose move held once', () => {
    const moves = [move('flip', 'Declining', 't4'), move('flip', 'Alive', 't3'), move('flip', 'Declining', 't2'), move('deep', 'Declining', 't1')];
    expect(featuredMove(moves, () => 'held', reserve)?.mint).toBe('deep');
  });

  it('prefers a held move into Zombie, then the deeper pool', () => {
    const moves = [move('deep', 'Alive', 't3'), move('thin', 'Zombie', 't2'), move('zombie', 'Zombie', 't1')];
    expect(featuredMove(moves, () => 'held', reserve)?.mint).toBe('zombie');
  });

  it('skips moves that went back or have no later reading', () => {
    const moves = [move('zombie', 'Zombie', 't2'), move('deep', 'Declining', 't1')];
    const outcome = (m: { mint: string }) => (m.mint === 'zombie' ? 'reverted' : 'held');
    expect(featuredMove(moves, outcome, reserve)?.mint).toBe('deep');
    expect(featuredMove(moves, () => 'pending', reserve)?.mint).toBe('zombie');
  });
});
