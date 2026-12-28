import { describe, expect, it } from 'vitest';
import { pack, unpack } from '../shared/pack.ts';

const through = (value: unknown) => JSON.stringify(unpack(JSON.parse(JSON.stringify(pack(value)))));

describe('pack', () => {
  it('returns the same JSON for every kind of value', () => {
    const many = Object.fromEntries(Array.from({ length: 200 }, (_, index) => [`mint${index}`, { at: [index, null], nested: { index } }]));
    for (const value of [
      null, 0, -0.1, 0.00012398471928374, 1e21, 'text', '', true, [], {}, [[]], [0, 1], [-1, ['a'], 1], [{}, {}], many, { many },
      [{ a: 1 }, { a: null }, {}, { b: 1, a: 2 }, { a: 2, b: 1 }],
      { a: { a: { a: 1 } } }, [{ a: { a: 1 } }, { a: 2 }], [{ a: [{ a: [] }, { a: 3 }] }, { a: 4 }],
      [undefined, { a: undefined, b: 1 }], new Date(0), { at: new Date(0) },
    ]) expect(through(value)).toBe(JSON.stringify(value));
  });
  it('writes each key once', () => {
    const rows = Array.from({ length: 50 }, (_, reserve) => ({ reserve, metrics: { volume: reserve } }));
    expect(JSON.stringify(pack(rows)).match(/reserve|volume/g)).toHaveLength(2);
  });
});
