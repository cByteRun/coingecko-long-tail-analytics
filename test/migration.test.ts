import { describe, expect, it } from 'vitest';
import { methodology as m } from '../shared/methodology.ts';
import type { Candle } from '../shared/types.ts';
import { poolActivity, type PoolInput } from '../server/lifecycle/pools.ts';

/** Pool Migration, docs/METHODOLOGY.md#pool-migration. Synthetic, illustrative pools and candles. */
const plain = (lines: string[]) => lines.join(' ').replace(/[⁠-⁤]/g, '');
const h = 3600000;
const now = Date.parse('2026-12-13T20:30:00Z');
const moveAt = '2026-12-13T10:15:00Z';
const split = Date.parse('2026-12-13T10:00:00Z');
/** Hourly candles: `before` USD per hour before the split hour, `after` per hour from the next hour. */
const candles = (before: number, after: number): Candle[] => Array.from({ length: 48 }, (_, i) => {
  const t = Math.floor(now / h) * h - (47 - i) * h;
  return { t, o: 1, h: 1, l: 1, c: 1, v: t < split ? before : t === split ? 999999 : after };
});
const pool = (id: string, main: boolean, before: number, after: number, reserveUsd = 100000): PoolInput =>
  ({ pool: `${id}xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx${id}`, dex: 'Dex', main, reserveUsd, candles: candles(before, after) });

describe('poolActivity', () => {
  it('uses equal windows, leaves out the split hour and the unfinished hour', () => {
    const result = poolActivity({ pools: [pool('A', true, 10, 20)], moveAt, now, seed: 's' });
    // After: 11:00 to 19:59, nine full hours; before: the nine hours before 10:00.
    expect(result.window).toMatchObject({ hours: 9, move: true, totalBefore: 90, totalAfter: 180 });
    expect(result.verdict).toBe('single');
    expect(plain(result.text)).toMatch(/trades in one listed pool/);
  });

  it('names a move out of the main pool and compares its change with the token across pools', () => {
    const result = poolActivity({ pools: [pool('A', true, 60, 20), pool('B', false, 40, 60)], moveAt, now, seed: 's' });
    expect(result.verdict).toBe('moved_out');
    expect(result.mainChange).toBeCloseTo(-2 / 3);
    expect(result.totalChange).toBeCloseTo(-0.2);
    expect(plain(result.text)).toMatch(/moved out of the main pool.*from 60% to 25%.*changed −67%, the token's across pools −20%/);
  });

  it('names a move into the main pool', () => {
    const result = poolActivity({ pools: [pool('A', true, 40, 70), pool('B', false, 60, 30)], moveAt, now, seed: 's' });
    expect(result.verdict).toBe('moved_in');
    expect(plain(result.text)).toMatch(/shows more growth than the token/);
  });

  it('a shift just under shiftMin is held; a total drop of fadeMin is faded', () => {
    const under = (1 - m.pools.shiftMin) * 100 + 1; // main share falls by just under shiftMin
    expect(poolActivity({ pools: [pool('A', true, 100, under), pool('B', false, 0, 100 - under)], moveAt, now, seed: 's' }).verdict).toBe('held');
    const faded = poolActivity({ pools: [pool('A', true, 50, 50 * (1 - m.pools.fadeMin)), pool('B', false, 50, 50 * (1 - m.pools.fadeMin))], moveAt, now, seed: 's' });
    expect(faded.verdict).toBe('faded');
    expect(plain(faded.text)).toMatch(/fell in every compared pool/);
  });

  it('does not compare under windowMinHours and says why', () => {
    const result = poolActivity({ pools: [pool('A', true, 1, 1), pool('B', false, 1, 1)], moveAt: new Date(now - h).toISOString(), now, seed: 's' });
    expect(result.verdict).toBe('too_soon');
    expect(result.pools.every((row) => row.before === null)).toBe(true);
  });

  it('names depth across pools only when the others add depthMin', () => {
    const deep = poolActivity({ pools: [pool('A', true, 1, 1, 100000), pool('B', false, 1, 1, 100000)], moveAt, now, seed: 's' });
    expect(plain(deep.text)).toMatch(/reserve is \$200K, 2\.0× the main pool's \$100K.*estimate by reserve/);
    const shallow = poolActivity({ pools: [pool('A', true, 1, 1, 100000), pool('B', false, 1, 1, 100000 * (m.pools.depthMin - 1) - 1)], moveAt, now, seed: 's' });
    expect(plain(shallow.text)).not.toMatch(/reserve is/);
  });
});

describe('Pool Migration on a stored snapshot', () => {
  it('compares nothing and says pools are read only for the newest snapshot', () => {
    const result = poolActivity({ pools: [], moveAt: null, now: Date.parse('2026-12-13T14:00:00Z'), seed: 's', archived: true });
    expect(result.window.archived).toBe(true);
    expect(result.brief).toMatch(/read only for the newest snapshot/);
  });
});

it('POOL-02 prioritizes a shift away from the main pool when both pools also lose volume', () => {
  const result = poolActivity({ pools: [pool('A', true, 80, 5), pool('B', false, 20, 15)], moveAt, now, seed: 'test' });
  expect(result).toMatchObject({ verdict: 'moved_out', window: { totalBefore: 900, totalAfter: 180 } });
  expect(result.totalChange).toBeCloseTo(-0.8);
});
