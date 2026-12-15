import { describe, expect, it } from 'vitest';
import { methodology as m } from '../shared/methodology.ts';
import type { State } from '../shared/types.ts';
import { goldenHold, type HoldRow } from '../server/lifecycle/retention.ts';

/** Does Golden hold Alive, docs/METHODOLOGY.md#does-golden-hold-alive. Synthetic, illustrative readings. */
const plain = (lines: string[]) => lines.join(' ').replace(/[⁠-⁤]/g, '');
const h = 3600000;
const deep = m.positionProbeUsd / m.exit.high * 2;
/** A reading in `state`; `golden` turns an Alive reading into a Golden one. */
const reading = (mint: string, hour: number, state: State, golden: boolean): HoldRow => ({
  mint, t: hour * h, state: golden && state === 'Alive' ? 'Golden' : state, reserve: deep,
});
/** A token read at 0h and again at the horizon. */
const token = (mint: string, golden: boolean, later: State) => [reading(mint, 0, 'Alive', golden), reading(mint, m.goldenHold.hours, later, golden)];

describe('goldenHold', () => {
  it('counts one reading per token, preferring its first Golden one', () => {
    const rows = [
      reading('a', 0, 'Alive', false), reading('a', 1, 'Alive', true), reading('a', m.goldenHold.hours, 'Alive', true), reading('a', m.goldenHold.hours + 1, 'Declining', true),
    ];
    const result = goldenHold(rows, 's');
    expect(result.groups.golden).toMatchObject({ n: 1, held: 0 });
    expect(result.groups.other.n).toBe(0);
  });

  it('skips readings without a later reading inside the tolerance', () => {
    const rows = [reading('a', 0, 'Alive', true), reading('a', m.goldenHold.hours + m.goldenHold.toleranceHours + 1, 'Alive', true)];
    expect(goldenHold(rows, 's').groups.golden.n).toBe(0);
  });

  it('claims no difference under minGroup and still shows the counts', () => {
    const rows = [...token('g', true, 'Alive'), ...Array.from({ length: 12 }, (_, i) => token(`o${i}`, false, i % 2 ? 'Alive' : 'Declining')).flat()];
    const result = goldenHold(rows, 's');
    expect(result.p).toBeNull();
    expect(plain(result.text)).toMatch(/Golden ones still read Alive in 1 of 1, other Alive ones in 6 of 12.*no difference is claimed/);
  });

  it('tests the pairs with a one-sided Fisher exact test', () => {
    const golden = Array.from({ length: 12 }, (_, i) => token(`g${i}`, true, 'Alive')).flat();
    const other = Array.from({ length: 12 }, (_, i) => token(`o${i}`, false, i < 3 ? 'Alive' : 'Declining')).flat();
    const result = goldenHold([...golden, ...other], 's');
    expect(result.groups.goldenHigh).toMatchObject({ n: 12, held: 12 });
    expect(result.pHigh!).toBeLessThan(m.goldenHold.alpha);
    expect(plain(result.text)).toMatch(/Golden held Alive more often at a one-sided Fisher exact p of <0\.001.*Exploratory/);
    const even = goldenHold([...golden, ...Array.from({ length: 12 }, (_, i) => token(`e${i}`, false, 'Alive')).flat()], 's');
    expect(plain(even.text)).toMatch(/not significant/);
  });
});

it('HIST-03 matches Exit High on the earlier observation even when the later pool loses depth', () => {
  const [first, later] = token('g', true, 'Alive');
  const [thinFirst, deepLater] = token('o', false, 'Alive');
  const result = goldenHold([first, { ...later, reserve: 1000 }, { ...thinFirst, reserve: 1000 }, deepLater], 'test');
  expect(result.groups.goldenHigh).toMatchObject({ n: 1, held: 1 });
  expect(result.groups.otherHigh.n).toBe(0);
});
