import { describe, expect, it } from 'vitest';
import { methodology as m } from '../shared/methodology.ts';
import type { Metrics, State } from '../shared/types.ts';
import { faded, fisherGreater, forwardResults, summarize, type Grade, type Lock, type LockToken } from '../server/forward.ts';

/** Forward test rules F1, docs/VALIDATION.md#forward-test. Synthetic inputs. */

const metrics = (reserveUsd: number | null): Metrics => ({
  priceUsd: 1, pricePath: [], priceChange24h: 0, marketCapUsd: null, fdvUsd: null, reserveUsd,
  volume: { m5: 0, h1: 0, h6: 0, h24: 0 }, trades: { h1: 0, h6: 0, h24: 100 }, buys24h: 50, sells24h: 50,
  wallets: { h1: 1, h6: 5, h24: 20 }, buyers24h: 10, sellers24h: 10,
});
const token = (mint: string, state: State, reserveUsd = 100000): LockToken => ({
  mint, pool: `pool-${mint}`, symbol: mint, trending: false, poolCreatedAt: null, state, code: '', score: 0, metrics: metrics(reserveUsd),
});
const graded = (mint: string, reserveUsd: number | null, trades24h: number | null, state: State | null = 'Alive') =>
  ({ mint, reserveUsd, trades24h, volume24h: null, state, code: null });

describe('faded', () => {
  const locked = token('a', 'Alive', 100000);
  it('a pool with no trade in 24h has faded', () => expect(faded(locked, graded('a', 100000, 0))).toBe(true));
  it('a reserve below the classification floor has faded', () => expect(faded(locked, graded('a', m.minLifecycleReserve - 1, 50))).toBe(true));
  it('a reserve that fell by fadeReserveDrop has faded, one step less has not', () => {
    expect(faded(locked, graded('a', 100000 * (1 - m.forward.fadeReserveDrop), 50))).toBe(true);
    expect(faded(locked, graded('a', 100000 * (1 - m.forward.fadeReserveDrop) + 1, 50))).toBe(false);
  });
  it('a pool not re-read is neither faded nor kept', () => {
    expect(faded(locked, undefined)).toBeNull();
    expect(faded(locked, graded('a', null, null, null))).toBeNull();
  });
});

describe('fisherGreater', () => {
  it('matches the lady tasting tea table', () => expect(fisherGreater(3, 1, 1, 3)).toBeCloseTo(0.2429, 4));
  it('is 1 when the tested group has no event', () => expect(fisherGreater(0, 10, 5, 5)).toBeCloseTo(1, 10));
  it('is small for a clear difference', () => expect(fisherGreater(10, 0, 0, 10)).toBeLessThan(0.0001));
});

describe('summarize', () => {
  it('reproduces the published F1 age counts from the locked snapshot and grade', () => {
    const summary = forwardResults().graded.find((item) => item.lock === '2026-12-13T1421Z' && item.horizon === 24)!;
    const alive = summary.ageBreakdown.filter(({ state }) => state === 'Alive');
    expect(alive).toEqual([
      { state: 'Alive', age: 'under24h', locked: 211, read: 211, faded: 168 },
      { state: 'Alive', age: 'atLeast24h', locked: 62, read: 62, faded: 13 },
      { state: 'Alive', age: 'unknown', locked: 0, read: 0, faded: 0 },
    ]);
  });

  const tokens = [
    ...Array.from({ length: 10 }, (_, i) => token(`z${i}`, 'Zombie')),
    ...Array.from({ length: 20 }, (_, i) => token(`a${i}`, 'Alive')),
    token('gone', 'Declining'),
  ];
  const lock: Lock = { id: 'L', snapshotAsOf: '2026-12-13T00:00:00.000Z', lockedAt: '', methodology: m.version, rules: 'F1', tokens };
  const grade: Grade = {
    lock: 'L', horizon: 24, gradedAt: '', hours: 24.2, methodology: m.version,
    tokens: [
      ...Array.from({ length: 10 }, (_, i) => graded(`z${i}`, i < 8 ? 100 : 100000, 50, i < 8 ? 'Unknown' : 'Zombie')),
      ...Array.from({ length: 20 }, (_, i) => graded(`a${i}`, i < 2 ? 100 : 100000, 50)),
    ],
  };
  const summary = summarize(lock, grade);
  const row = (state: State) => summary.rows.find((item) => item.state === state)!;

  it('counts fade by locked state and keeps pools not re-read apart', () => {
    expect(row('Zombie')).toMatchObject({ locked: 10, read: 10, faded: 8 });
    expect(row('Alive')).toMatchObject({ locked: 20, read: 20, faded: 2 });
    expect(row('Declining')).toMatchObject({ locked: 1, read: 0, unread: 1, faded: 0 });
  });
  it('fills the matrix with the graded state', () => expect(row('Zombie').to).toMatchObject({ Unknown: 8, Zombie: 2 }));
  it('tests H1 against Alive and leaves an empty group untested', () => {
    const [h1, h2] = summary.tests;
    expect(h1).toMatchObject({ id: 'H1', k: 8, n: 10, baseK: 2, baseN: 20, supported: true });
    expect(h2).toMatchObject({ id: 'H2', n: 0, p: null, supported: false });
  });
  it('counts a $1K position that lost an Exit level', () => expect(row('Zombie').exitNarrowed).toBe(8));
});

describe('summarize under rules F2', () => {
  const flow = (level: 'Inflow' | 'Steady' | 'Outflow' | 'Unknown', lp: 'removed' | null = null) => ({ level, change: null, lp, hours: 6 });
  const tokens: LockToken[] = [
    ...Array.from({ length: 10 }, (_, i) => ({ ...token(`o${i}`, 'Alive'), flow: flow('Outflow', i === 0 ? 'removed' : null) })),
    ...Array.from({ length: 20 }, (_, i) => ({ ...token(`s${i}`, 'Alive'), flow: flow('Steady') })),
    ...Array.from({ length: 4 }, (_, i) => ({ ...token(`i${i}`, 'Golden'), flow: flow('Inflow') })),
    { ...token('u', 'Alive'), flow: flow('Unknown') },
  ];
  const lock: Lock = { id: 'F', snapshotAsOf: '2026-12-14T00:00:00.000Z', lockedAt: '', methodology: m.version, rules: 'F2', tokens };
  const grade: Grade = {
    lock: 'F', horizon: 24, gradedAt: '', hours: 24, methodology: m.version,
    tokens: tokens.map((t) => graded(t.mint, /^o[0-8]$/.test(t.mint) || t.mint === 's0' ? 100 : 100000, 50)),
  };
  const summary = summarize(lock, grade);
  it('counts fade by flow level and LP removed', () => {
    expect(summary.flows).toEqual([
      { level: 'Inflow', locked: 4, read: 4, faded: 0 },
      { level: 'Steady', locked: 20, read: 20, faded: 1 },
      { level: 'Outflow', locked: 10, read: 10, faded: 9 },
      { level: 'LP removed', locked: 1, read: 1, faded: 1 },
    ]);
  });
  it('tests H3 and H4 against Steady', () => {
    expect(summary.flowTests![0]).toMatchObject({ id: 'H3', level: 'Outflow', k: 9, n: 10, baseK: 1, baseN: 20, supported: true });
    expect(summary.flowTests![1]).toMatchObject({ id: 'H4', level: 'Inflow', k: 0, n: 4, supported: false });
  });
  it('reports Golden as its own row and keeps H1 and H2', () => {
    expect(summary.rows.find((row) => row.state === 'Golden')).toMatchObject({ locked: 4, read: 4 });
    expect(summary.tests.map((test) => test.id)).toEqual(['H1', 'H2']);
  });
  it('adds nothing to an F1 lock', () => {
    const f1 = summarize({ ...lock, rules: 'F1' }, grade);
    expect(f1.flows).toBeUndefined();
    expect(f1.rows.some((row) => row.state === 'Golden')).toBe(false);
  });
});

describe('summarize under rules F3', () => {
  const flow = (level: 'Inflow' | 'Steady' | 'Outflow' | 'Unknown', lp: 'removed' | null = null) => ({ level, change: null, lp, hours: 6 });
  const at = '2026-12-15T00:00:00.000Z';
  const created = (hours: number) => new Date(Date.parse(at) - hours * 3600000).toISOString();
  // Synthetic lock: 4 LP removed (all fade), 12 young Alive Steady (6 fade), 8 mature Alive Steady (0 fade),
  // 3 Golden Steady (0 fade), 4 Alive at Exit Low (reserve $2K: a $1K probe is half the pool; 3 fade).
  const tokens: LockToken[] = [
    ...Array.from({ length: 4 }, (_, i) => ({ ...token(`lp${i}`, 'Alive'), poolCreatedAt: created(5), flow: flow('Outflow', 'removed') })),
    ...Array.from({ length: 12 }, (_, i) => ({ ...token(`y${i}`, 'Alive'), poolCreatedAt: created(3), flow: flow('Steady') })),
    ...Array.from({ length: 8 }, (_, i) => ({ ...token(`m${i}`, 'Alive'), poolCreatedAt: created(72), flow: flow('Steady') })),
    ...Array.from({ length: 3 }, (_, i) => ({ ...token(`g${i}`, 'Golden'), poolCreatedAt: created(30), flow: flow('Steady') })),
    ...Array.from({ length: 4 }, (_, i) => ({ ...token(`x${i}`, 'Alive', 2000), poolCreatedAt: created(40), flow: flow('Unknown') })),
  ];
  const fades = (mint: string) => mint.startsWith('lp') || /^y[0-5]$/.test(mint) || /^x[0-2]$/.test(mint);
  const lock: Lock = { id: 'F3', snapshotAsOf: at, lockedAt: '', methodology: m.version, rules: 'F3', tokens };
  const grade: Grade = { lock: 'F3', horizon: 24, gradedAt: '', hours: 24, methodology: m.version, tokens: tokens.map((t) => graded(t.mint, fades(t.mint) ? 100 : t.metrics.reserveUsd, 50)) };
  const summary = summarize(lock, grade);
  const test = (id: string) => summary.markerTests!.find((item) => item.id === id)!;

  it('registers H5 to H9 in order, each against its own base', () => {
    expect(summary.markerTests!.map((item) => [item.id, item.label, item.against])).toEqual([
      ['H5', 'LP removed', 'Steady'], ['H6', 'Exit Low', 'Exit High'], ['H7', 'Alive', 'Golden'], ['H8', 'Wallet risk', 'Wallet clear'], ['H9', 'Alive <24h', 'Alive 24h+'],
    ]);
  });
  it('H5: LP removed against Steady pools without an LP reading', () => expect(test('H5')).toMatchObject({ k: 4, n: 4, baseK: 6, baseN: 23, supported: true }));
  it('H6: a $1K position at Exit Low against Exit High', () => expect(test('H6')).toMatchObject({ k: 3, n: 4, baseK: 10, baseN: 27 }));
  it('H7: Alive against Golden, so support means Golden held up better', () => expect(test('H7')).toMatchObject({ k: 13, n: 28, baseK: 0, baseN: 3 }));
  it('H8: any Wallet Check risk reading against none', () => expect(test('H8')).toMatchObject({ k: 7, n: 8, baseK: 6, baseN: 23, supported: true }));
  it('H9: young Alive pools against Alive 24h or older (the F1 post-hoc split, now registered)', () => {
    // The four LP removed tokens are Alive and 5h old, so they count as young too.
    expect(test('H9')).toMatchObject({ k: 10, n: 16, baseK: 3, baseN: 12 });
  });
  it('keeps H1 to H4 and adds nothing to F1 or F2 locks', () => {
    expect(summary.tests.map((item) => item.id)).toEqual(['H1', 'H2']);
    expect(summary.flowTests!.map((item) => item.id)).toEqual(['H3', 'H4']);
    expect(summarize({ ...lock, rules: 'F2' }, grade).markerTests).toBeUndefined();
    expect(summarize({ ...lock, rules: 'F1' }, grade).markerTests).toBeUndefined();
  });
});

describe('exitTrend', async () => {
  const { exitTrend } = await import('../server/exit.ts');
  const at = '2026-12-13T00:00:00.000Z';
  it('names a narrowed exit when the same position loses a level as the reserve falls', () => {
    const trend = exitTrend(5000, { at, reserveUsd: 100000 }, 10000, 's')!;
    expect(trend).toMatchObject({ basis: 'holder', before: { level: 'High' }, now: { level: 'Low' } });
    expect(trend.text).toMatch(/^Exit narrowed/);
    expect(trend.text).toContain('estimate by reserve');
  });
  it('falls back to the reference position without a holder estimate', () => {
    expect(exitTrend(null, { at, reserveUsd: 100000 }, 100000, 's')).toMatchObject({ basis: 'reference', positionUsd: m.positionProbeUsd });
  });
  it('reads a reserve move under liquidityEvent as a reserve that held', () => {
    expect(exitTrend(null, { at, reserveUsd: 100000 }, 100000 * (1 + m.liquidityEvent / 2), 's')!.text).toMatch(/held near/);
  });
  it('is null without an earlier reserve', () => expect(exitTrend(5000, { at, reserveUsd: null }, 1000, 's')).toBeNull());
});

it('VAL-01 grades outcomes from the registered reserve and swap rules even when fresh state disagrees', () => {
  const locked = token('a', 'Zombie', 100000);
  expect(faded(locked, graded('a', 100000, 100, 'Dormant'))).toBe(false);
  expect(faded(locked, graded('a', 100000, 0, 'Alive'))).toBe(true);
  expect(faded(locked, graded('a', null, 100, 'Alive'))).toBeNull();
});

it('VAL-01 groups by age at lock and keeps invalid dates and unread outcomes visible', () => {
  const snapshotAsOf = '2026-12-15T00:00:00.000Z';
  const dates = ['2026-12-14T00:00:00.001Z', '2026-12-14T00:00:00.000Z', '2026-12-15T00:00:00.001Z', 'invalid', null];
  const tokens = dates.map((poolCreatedAt, index) => ({ ...token(String(index), 'Alive'), poolCreatedAt }));
  const lock: Lock = { id: 'age', snapshotAsOf, lockedAt: snapshotAsOf, methodology: m.version, rules: 'F1', tokens };
  const grade: Grade = {
    lock: lock.id, horizon: 48, gradedAt: '2026-12-17T00:00:00.000Z', hours: 48, methodology: m.version,
    tokens: [graded('4', 100000, 100), graded('1', 100000, 0, 'Dormant'), graded('0', 100000, 100)],
  };
  expect(summarize(lock, grade).ageBreakdown.filter(({ state }) => state === 'Alive')).toEqual([
    { state: 'Alive', age: 'under24h', locked: 1, read: 1, faded: 0 },
    { state: 'Alive', age: 'atLeast24h', locked: 1, read: 1, faded: 1 },
    { state: 'Alive', age: 'unknown', locked: 3, read: 1, faded: 0 },
  ]);
});

describe('published forward artifacts', () => {
  it('serves the original lock bytes with the checksum and timestamp receipt in the manifest', async () => {
    const { createHash } = await import('node:crypto');
    const { app } = await import('../server/app.ts');
    const response = await app.request('/api/proof/forward');
    expect(response.status).toBe(200);
    const manifest = await response.json();
    const seal = manifest.seals.find(({ id }: { id: string }) => id === '2026-12-13T1421Z');
    expect(seal).toMatchObject({ hashMatches: true, timestampReceipt: true, tokens: 727 });
    const download = await app.request(`/api/proof/forward/${seal.id}/json`);
    expect(download.headers.get('content-disposition')).toContain('attachment');
    expect(createHash('sha256').update(new Uint8Array(await download.arrayBuffer())).digest('hex')).toBe(seal.sha256);
    expect((await app.request(`/api/proof/forward/${seal.id}/ots`)).status).toBe(200);
    expect((await app.request('/api/proof/forward/ledger/json')).status).toBe(404);
  });

  it('exports the grade counts by locked state and pool age with unread coverage', async () => {
    const { app } = await import('../server/app.ts');
    const csv = await app.request('/api/proof/outcomes.csv');
    const rows = (await csv.text()).trim().split('\n');
    expect(rows[0]).toContain('reread,faded,persisted,unread');
    expect(rows.find((row) => row.startsWith('2026-12-13T1421Z,F1,24,') && row.includes(',Alive,under24h,'))).toMatch(/,211,211,168,43,0$/);
  });
});
