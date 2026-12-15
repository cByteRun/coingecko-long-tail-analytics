import { describe, expect, it } from 'vitest';
import { methodology } from '../shared/methodology.ts';
import { depthBand, fourReads, outcomeOf } from '../shared/regime.ts';
import type { OutcomeTable } from '../shared/types.ts';
import { depthLine, regimeSummary } from '../server/lifecycle/regime.ts';

const table: OutcomeTable = {
  hours: 24, since: '2026-12-01T00:00:00Z',
  rows: [
    { from: 'Alive', band: 'High', to: 'Alive', n: 12 }, { from: 'Alive', band: 'High', to: 'Dormant', n: 3 },
    { from: 'Alive', band: 'Low', to: 'Dormant', n: 16 }, { from: 'Alive', band: 'Low', to: 'Alive', n: 4 },
    { from: 'Zombie', band: 'Low', to: 'Unknown', n: 2 },
  ],
};
const deep = methodology.positionProbeUsd / methodology.exit.high * 2;
const thin = methodology.positionProbeUsd / methodology.exit.medium / 2;
const metrics = (buyers: number, sellers: number, wallets: number, reserveUsd: number) => ({ wallets: { h1: null, h6: null, h24: wallets }, buyers24h: buyers, sellers24h: sellers, reserveUsd });

describe('four reads', () => {
  it('bands depth by the reference position', () => {
    expect(depthBand(deep)).toBe('High');
    expect(depthBand(thin)).toBe('Low');
    expect(depthBand(0)).toBe('Unknown');
    expect(depthBand(null)).toBe('Unknown');
  });

  it('sums outcomes by state and band, faded excluding the same state', () => {
    expect(outcomeOf(table, 'Alive')).toMatchObject({ n: 35, faded: 19, kept: 16 });
    expect(outcomeOf(table, 'Alive', 'Low')).toMatchObject({ n: 20, faded: 16 });
  });

  it('reads a deep, buying, holding token with inflow as steady', () => {
    const reads = fourReads({ state: 'Alive', metrics: metrics(80, 30, 100, deep), liquidity: { level: 'Inflow', lp: 'added' }, durability: 'Holding' }, table);
    expect(reads).toMatchObject({ who: 'good', liquidity: 'good', dayLater: 'good', hold: 'good', verdict: 'steady' });
    expect(reads.faded).toEqual({ n: 15, k: 3, band: 'High' });
  });

  it('reads a thin, two-way, outflowing token as at risk', () => {
    const reads = fourReads({ state: 'Alive', metrics: metrics(90, 90, 100, thin), liquidity: { level: 'Outflow', lp: null }, durability: 'Unsettled' }, table);
    expect(reads.who).toBe('risk');
    expect(reads.dayLater).toBe('risk');
    expect(reads.verdict).toBe('risk');
  });

  it('falls back to the state, then to unread, below confirmMin', () => {
    const middle = methodology.positionProbeUsd / ((methodology.exit.high + methodology.exit.medium) / 2);
    expect(fourReads({ state: 'Alive', metrics: metrics(1, 1, 2, middle) }, table).faded).toEqual({ n: 35, k: 19, band: null });
    expect(fourReads({ state: 'Zombie', metrics: metrics(1, 1, 2, thin) }, table).dayLater).toBe('unread');
    expect(fourReads({ state: 'Alive', metrics: null }, null).verdict).toBe('unread');
  });

  it('groups by verdict with value shares and phrases the wallet line', () => {
    const steady = fourReads({ state: 'Alive', metrics: metrics(80, 30, 100, deep), liquidity: { level: 'Inflow', lp: null }, durability: 'Holding' }, table);
    const risk = fourReads({ state: 'Alive', metrics: metrics(90, 90, 100, thin), liquidity: { level: 'Outflow', lp: null }, durability: 'Unsettled' }, table);
    const summary = regimeSummary([{ mint: 'a', weight: 300, reads: steady }, { mint: 'b', weight: 100, reads: risk }], 'wallet', 'seed');
    expect(summary.groups.find((group) => group.verdict === 'steady')).toMatchObject({ count: 1, share: 0.75 });
    expect(summary.text[0]).toMatch(/hold steady/);
    expect(regimeSummary([], 'scope', 'seed').text[0]).toMatch(/No token/);
  });

  it('compares deep and thin pools only when both are counted', () => {
    expect(depthLine(table, 'seed')[0]).toMatch(/3.*of.*15.*16.*of.*20/);
    expect(depthLine({ ...table, rows: table.rows.filter((row) => row.band !== 'High') }, 'seed')).toEqual([]);
  });
});
