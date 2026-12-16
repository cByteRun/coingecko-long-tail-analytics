import { describe, expect, it } from 'vitest';
import { methodology } from '../shared/methodology.ts';
import { mainPool, type PoolObservation } from '../server/universe/pools.ts';

// Synthetic pools, illustrative values from the Wallet Check review (docs/VALIDATION_CASES.md#discrepancies, 17 and 19).
const pool = (name: string, reserveUsd: number, h24: number) => ({ pool: name, metrics: { reserveUsd, trades: { h24 } } }) as unknown as PoolObservation;

describe('mainPool', () => {
  it('prefers the largest active pool over a larger idle one', () => {
    expect(mainPool([pool('idle', 98569, 0), pool('active', 9522, 64), pool('small', 6369, 973)])?.pool).toBe('active');
  });

  it('ignores an active dust pool below mainPoolActiveShare of the largest reserve', () => {
    const largest = 5000;
    expect(mainPool([pool('idle', largest, 0), pool('dust', largest * methodology.mainPoolActiveShare * 0.5, 3)])?.pool).toBe('idle');
  });

  it('falls back to the largest reserve when nothing traded', () => {
    expect(mainPool([pool('a', 10, 0), pool('b', 20, 0)])?.pool).toBe('b');
    expect(mainPool([])).toBeUndefined();
  });
});
