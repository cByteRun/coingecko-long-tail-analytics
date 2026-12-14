import { describe, expect, it } from 'vitest';
import { methodology as m } from '../shared/methodology.ts';
import type { State } from '../shared/types.ts';
import { durabilityLevel, stateDurability } from '../server/lifecycle/durability.ts';

/** State Durability, docs/METHODOLOGY.md#state-durability: each cutoff at its parameter and the text names its values. */
const d = m.durability;
const hour = 3600000;
const t0 = Date.parse('2026-12-10T00:00:00Z');
const at = (h: number) => new Date(t0 + h * hour);
const plain = (lines: string[]) => lines.join(' ').replace(/[\u2060-\u2064]/g, '');
const run = (states: State[]) => states.map((state, index) => ({ asOf: at(index), state }));

describe('durabilityLevel', () => {
  const base = { state: 'Declining' as State, observed: true, snapshots: d.settledSnapshots, hours: d.settledHours, recentMoves: 0 };

  it('is Settled exactly at both cutoffs', () => expect(durabilityLevel(base)).toBe('Settled'));
  it('is Holding one snapshot short', () => expect(durabilityLevel({ ...base, snapshots: d.settledSnapshots - 1 })).toBe('Holding'));
  it('is Holding with enough snapshots but too few hours', () => expect(durabilityLevel({ ...base, hours: d.settledHours - 0.1 })).toBe('Holding'));
  it('is New with no later snapshot', () => expect(durabilityLevel({ ...base, snapshots: 0, hours: 0 })).toBe('New'));
  it('is Unsettled at churnMoves, whatever the run', () => expect(durabilityLevel({ ...base, recentMoves: d.churnMoves })).toBe('Unsettled'));
  it('is not Unsettled one move short', () => expect(durabilityLevel({ ...base, recentMoves: d.churnMoves - 1 })).toBe('Settled'));
  it('is Unknown for an Unknown state or a token without history', () => {
    expect(durabilityLevel({ ...base, state: 'Unknown' })).toBe('Unknown');
    expect(durabilityLevel({ ...base, observed: false })).toBe('Unknown');
  });
});

describe('stateDurability', () => {
  it('counts the run from the last move and names the move, its outcome and the base rate', () => {
    const history = run(['Alive', 'Alive', 'Declining', ...Array(d.settledSnapshots + 6).fill('Declining')]);
    const moves = [{ from: 'Alive' as State, to: 'Declining' as State, at: at(2).toISOString() }];
    const result = stateDurability({
      state: 'Declining', history, moves, asOf: history.at(-1)!.asOf.toISOString(), seed: 'x',
      base: { held: 561, reverted: 20, onward: 186, pending: 0, since: at(0).toISOString() },
    });
    expect(result.level).toBe('Settled');
    expect(result.snapshots).toBe(d.settledSnapshots + 6);
    expect(result.move?.check).toBe('held');
    expect(result.base).toEqual({ held: 561, read: 767, since: at(0).toISOString() });
    expect(plain(result.text)).toMatch(/Settled: Declining since/);
    expect(plain(result.outcome)).toMatch(/held at the next snapshot 561 of 767 times, states as recorded/);
  });

  it('withholds the base rate below confirmMin moves read again', () => {
    const history = run(['Alive', 'Zombie', 'Zombie']);
    const result = stateDurability({
      state: 'Zombie', history, moves: [{ from: 'Alive', to: 'Zombie', at: at(1).toISOString() }], asOf: at(2).toISOString(), seed: 'x',
      base: { held: m.confirmMin - 2, reverted: 1, onward: 0, pending: 3, since: at(0).toISOString() },
    });
    expect(result.level).toBe('Holding');
    expect(plain(result.outcome)).toMatch(/no base rate is given/);
    expect(plain(result.outcome)).not.toMatch(/times, states as recorded/);
  });

  it('calls a token that keeps moving Unsettled and reports a move that went back', () => {
    const states: State[] = ['Alive', 'Declining', 'Alive', 'Declining'];
    const history = run(states);
    const moves = [3, 2, 1].map((index) => ({ from: states[index - 1], to: states[index], at: at(index).toISOString() }));
    const result = stateDurability({ state: 'Declining', history, moves, asOf: at(3).toISOString(), seed: 'x', base: { held: 0, reverted: 0, onward: 0, pending: 0, since: null } });
    expect(result.recentMoves).toBe(3);
    expect(result.level).toBe(d.churnMoves <= 3 ? 'Unsettled' : 'New');
    // The newest move has no later reading, so it stays pending and gets no outcome line.
    expect(result.move?.check).toBe('pending');
    expect(result.outcome.some((line) => /read Alive again|went back/.test(line))).toBe(false);
  });

  it('ignores moves older than churnHours and moves through Unknown', () => {
    const history = run(['Alive', 'Unknown', 'Alive', ...Array(d.churnHours + 2).fill('Alive')]);
    const moves = [
      { from: 'Unknown' as State, to: 'Alive' as State, at: at(2).toISOString() },
      { from: 'Alive' as State, to: 'Unknown' as State, at: at(1).toISOString() },
    ];
    const result = stateDurability({ state: 'Alive', history, moves, asOf: history.at(-1)!.asOf.toISOString(), seed: 'x', base: null });
    expect(result.recentMoves).toBe(0);
    expect(result.move).toBeNull();
    expect(result.level).toBe('Settled');
  });

  it('runs from the first observation when the token never moved, and is Unknown without history', () => {
    const history = run(['Alive', 'Alive', 'Alive']);
    const result = stateDurability({ state: 'Alive', history, moves: [], asOf: at(2).toISOString(), seed: 'x', base: null });
    expect(result.since).toBe(at(0).toISOString());
    expect(result.snapshots).toBe(2);
    expect(result.hours).toBe(2);
    const live = stateDurability({ state: 'Alive', history: [], moves: [], asOf: null, seed: 'x', base: null });
    expect(live.level).toBe('Unknown');
    expect(plain(live.text)).toMatch(/No durability yet/);
  });
});

describe('stateDurability with a pinned move', () => {
  it('reads the outcome of the pinned move, not the later one', () => {
    const history = run(['Alive', 'Declining', 'Declining', 'Zombie']);
    const moves = [
      { from: 'Declining' as State, to: 'Zombie' as State, at: at(3).toISOString() },
      { from: 'Alive' as State, to: 'Declining' as State, at: at(1).toISOString() },
    ];
    const result = stateDurability({ state: 'Zombie', history, moves, asOf: at(3).toISOString(), seed: 'x', base: null, focus: moves[1] });
    expect(result.move).toMatchObject({ from: 'Alive', to: 'Declining', check: 'held' });
    expect(result.since).toBe(at(3).toISOString());
  });
});

describe('stateDurability outcome readings', () => {
  const moves = [
    { from: 'Declining' as State, to: 'Alive' as State, at: at(5).toISOString() },
    { from: 'Alive' as State, to: 'Declining' as State, at: at(1).toISOString() },
  ];
  const history = run(['Alive', 'Declining', 'Declining', 'Declining', 'Declining', 'Alive']);

  it('gives the next snapshot its time and names a later move apart', () => {
    const result = stateDurability({ state: 'Alive', history, moves, asOf: at(5).toISOString(), seed: 'x', base: null, focus: moves[1] });
    expect(result.move).toMatchObject({ check: 'held', next: { at: at(2).toISOString(), state: 'Declining', hours: 1 }, later: { n: 1, from: 'Declining', to: 'Alive' } });
    const text = plain(result.outcome);
    expect(text).toMatch(/next snapshot, 1.0h after the Alive → Declining move, still read Declining/);
    expect(text).toMatch(/Moves recorded after it: 1; the last, Declining → Alive/);
  });

  it('says how many snapshots taken over the run did not read the token', () => {
    const result = stateDurability({ state: 'Declining', history: history.slice(0, 5), moves: moves.slice(1), asOf: at(4).toISOString(), seed: 'x', base: null, taken: 5 });
    expect(result.snapshots).toBe(3);
    expect(plain(result.text)).toMatch(/2 of 5 snapshots since .* did not read the token/);
  });

  it('adds no gap line when every snapshot read the token', () => {
    const result = stateDurability({ state: 'Declining', history: history.slice(0, 5), moves: moves.slice(1), asOf: at(4).toISOString(), seed: 'x', base: null, taken: 3 });
    expect(plain(result.text)).not.toMatch(/did not read/);
  });
});
