import { describe, expect, it } from 'vitest';
import { methodology as m } from '../shared/methodology.ts';
import { plain } from '../shared/marks.ts';
import type { Metrics, State, StateCode, TokenRow } from '../shared/types.ts';
import { check } from '../server/copy/render.ts';
import { mainPoolSwitches } from '../server/views/liquidity.ts';
import { flowLevel, flowsOf, flowTrack, flowWindowOk, liquidityFlow, splitChange } from '../server/lifecycle/liquidity.ts';

/**
 * Liquidity Flow, docs/METHODOLOGY.md#liquidity-flow: the cutoffs fire at their parameters, the price and depth split
 * holds the constant-product identity, a changed pool is not read, and the track record counts each outcome once.
 * All metrics here are synthetic.
 */

const asOf = new Date('2026-12-15T12:00:00Z');
const then = new Date(asOf.getTime() - m.liquidityFlow.hours * 3600000);
const metrics = (reserveUsd: number | null, priceUsd: number | null = 1, patch: Partial<Metrics> = {}): Metrics => ({
  priceUsd, pricePath: [], priceChange24h: 0, marketCapUsd: 1e6, fdvUsd: 1e6, reserveUsd,
  volume: { m5: 0, h1: 0, h6: 0, h24: 0 }, trades: { h1: 0, h6: 0, h24: 100 }, buys24h: 50, sells24h: 50,
  wallets: { h1: 0, h6: 0, h24: 40 }, buyers24h: 25, sellers24h: 20, ...patch,
});
const reading = (reserve: number | null, price: number | null = 1, dex = 'pumpswap', pool = 'P1') => ({ pool, dex, metrics: metrics(reserve, price) });
const read = (now: ReturnType<typeof reading>, before: ReturnType<typeof reading> | null) =>
  liquidityFlow(now, before ? { ...before, asOf: then } : null, asOf, 'seed');
const clean = (text: string) => check(plain(text), []).filter((problem) => problem !== 'number not traced to a slot');

describe('Liquidity Flow level', () => {
  it('Inflow at liquidityFlow.move, Outflow at −liquidityFlow.move, Steady between', () => {
    expect(flowLevel(m.liquidityFlow.move)).toBe('Inflow');
    expect(flowLevel(m.liquidityFlow.move - 0.001)).toBe('Steady');
    expect(flowLevel(-m.liquidityFlow.move)).toBe('Outflow');
    expect(flowLevel(-m.liquidityFlow.move + 0.001)).toBe('Steady');
    expect(flowLevel(null)).toBe('Unknown');
  });

  it('reads the reserve change against the same pool and says so in generated text', () => {
    const flow = read(reading(12000), reading(10000));
    expect(flow.level).toBe('Inflow');
    expect(flow.change).toBeCloseTo(0.2);
    expect(flow.hours).toBeCloseTo(m.liquidityFlow.hours);
    expect(plain(flow.text[0])).toMatch(/^Inflow: the main-pool reserve rose 20%/);
    for (const line of flow.text) expect(clean(line)).toEqual([]);
  });

  it('is Unknown without an earlier reading, with a changed pool or a zero reserve', () => {
    expect(read(reading(12000), null).level).toBe('Unknown');
    expect(read(reading(12000), reading(10000, 1, 'pumpswap', 'P2')).level).toBe('Unknown');
    expect(read(reading(12000), reading(0)).level).toBe('Unknown');
    expect(plain(read(reading(12000), null).text[0])).toMatch(/No reading of the same pool/);
  });

  it('accepts an earlier snapshot only within toleranceHours of the window', () => {
    const at = (hours: number) => new Date(asOf.getTime() - hours * 3600000);
    expect(flowWindowOk(asOf, at(m.liquidityFlow.hours + m.liquidityFlow.toleranceHours))).toBe(true);
    expect(flowWindowOk(asOf, at(m.liquidityFlow.hours + m.liquidityFlow.toleranceHours + 0.1))).toBe(false);
  });
});

describe('Price and depth split', () => {
  it('splits a constant-product reserve change so (1 + price)(1 + depth) = 1 + change', () => {
    const split = splitChange('pumpswap', 0.1, 1, 1.44)!;
    expect(split.price).toBeCloseTo(0.2);
    expect((1 + split.price) * (1 + split.depth)).toBeCloseTo(1.1);
  });

  it('reads swaps alone as no depth change: reserve with √price', () => {
    const flow = read(reading(10000 * Math.sqrt(4), 4), reading(10000, 1));
    expect(flow.depth).toBeCloseTo(0);
    expect(flow.lp).toBeNull();
  });

  it('names liquidity removed at −lpMove of depth and added at +lpMove', () => {
    const removed = read(reading(10000 * (1 - m.liquidityFlow.lpMove)), reading(10000));
    expect(removed.lp).toBe('removed');
    expect(plain(removed.text[1])).toMatch(/liquidity was removed/);
    expect(read(reading(10000 * (1 + m.liquidityFlow.lpMove)), reading(10000)).lp).toBe('added');
    expect(read(reading(10000 * (1 - m.liquidityFlow.lpMove / 2)), reading(10000)).lp).toBeNull();
  });

  it('does not split a pool outside liquidityPools', () => {
    const flow = read(reading(8000, 1, 'orca'), reading(10000, 1, 'orca'));
    expect(flow.level).toBe('Outflow');
    expect(flow.depth).toBeNull();
    expect(flow.lp).toBeNull();
    expect(plain(flow.text[1])).toMatch(/not constant-product/);
  });
});

describe('Track record', () => {
  const row = (mint: string, reserve: number, state: State, code: StateCode = 'STATE_ALIVE') => ({ mint, ...reading(reserve), state, code });
  const thenRows = [row('A', 13000, 'Alive'), row('B', 8000, 'Alive'), row('C', 10000, 'Alive'), row('D', 10000, 'Dormant'), row('E', 10000, 'Golden', 'STATE_GOLDEN')];
  const beforeRows = ['A', 'B', 'C', 'D', 'E'].map((mint) => ({ mint, ...reading(10000) }));
  const flows = flowsOf(thenRows, { asOf: new Date(then.getTime() - 6 * 3600000), rows: beforeRows }, then);

  it('counts faded, active and unread per flow level and marker, and leaves Dormant out', () => {
    const track = flowTrack({ asOf: then, rows: thenRows, flows }, { asOf, rows: [{ mint: 'A', state: 'Zombie' }, { mint: 'B', state: 'Alive' }, { mint: 'E', state: 'Alive' }] });
    const level = (name: string) => track.rows.find((entry) => entry.level === name)!;
    expect(level('Inflow')).toMatchObject({ n: 1, faded: 1, active: 0, unread: 0 });
    expect(level('Outflow')).toMatchObject({ n: 1, faded: 0, active: 1 });
    expect(level('Steady')).toMatchObject({ n: 2, active: 1, unread: 1 });
    expect(track.markers.find((marker) => marker.key === 'golden')).toMatchObject({ n: 1, active: 1 });
    // B's $8K reserve puts the reference position above exit.high: Medium.
    expect(track.markers.find((marker) => marker.key === 'exitHigh')!.n).toBe(3);
    expect(track.markers.find((marker) => marker.key === 'exitMedium')!.n).toBe(1);
    for (const line of track.text) expect(clean(line)).toEqual([]);
  });
});

describe('main-pool switches (Survival Study, liquidity between pools)', () => {
  // Synthetic, illustrative rows.
  const token = (mint: string, pool: string, reserveUsd: number, dex = 'pumpswap') =>
    ({ mint, pool, symbol: mint.slice(0, 3), name: mint, image: null, state: 'Alive', dex, launchpad: 'Pump.fun', metrics: { pool, reserveUsd } }) as unknown as TokenRow;
  const old = (pool: string | undefined, reserveUsd: number) => ({ metrics: { pool, reserveUsd } }) as unknown as Pick<TokenRow, 'metrics'>;

  it('lists a token whose stored earlier pool differs from the pool read now, largest new reserve first', () => {
    const rows = [token('A', 'poolA2', 5000, 'raydium'), token('B', 'poolB', 900), token('C', 'poolC2', 20000)];
    const before = new Map([['A', old('poolA1', 1000)], ['B', old('poolB', 800)], ['C', old('poolC1', 3000)]]);
    const switches = mainPoolSwitches(rows, before);
    expect(switches.map((row) => [row.mint, row.poolBefore, row.poolNow, row.venue])).toEqual([['C', 'poolC1', 'poolC2', 'PumpSwap'], ['A', 'poolA1', 'poolA2', 'Raydium']]);
    expect(switches[1]).toMatchObject({ reserveBefore: 1000, reserveNow: 5000 });
  });
  it('never calls a token switched when the earlier reading stored no pool or the token is new', () => {
    expect(mainPoolSwitches([token('A', 'poolA2', 5000), token('N', 'poolN', 100)], new Map([['A', old(undefined, 1000)]]))).toEqual([]);
  });
});
