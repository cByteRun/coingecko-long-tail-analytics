import { describe, expect, it } from 'vitest';
import { methodology as m } from '../shared/methodology.ts';
import type { Metrics, State } from '../shared/types.ts';
import { goldenHistory } from '../server/lifecycle/golden.ts';

/** Golden over time, docs/METHODOLOGY.md#golden-over-time. Synthetic, illustrative observations. */
const plain = (lines: string[]) => lines.join(' ').replace(/[⁠-⁤]/g, '');
const deep = m.positionProbeUsd / m.exit.high * 2;
const metrics = (over: Partial<Metrics> = {}): Metrics => ({
  priceUsd: 1, pricePath: [], priceChange24h: 0, marketCapUsd: 1e6, fdvUsd: 1e6, reserveUsd: deep,
  volume: { m5: 0, h1: 1, h6: 6, h24: 24 }, trades: { h1: 1, h6: 6, h24: 24 }, buys24h: 1, sells24h: 1,
  wallets: { h1: 1, h6: 1, h24: m.watch.goldenWallets }, buyers24h: 10, sellers24h: 10, ...over,
});
const at = (h: number) => new Date(Date.parse('2026-12-13T00:00:00Z') + h * 3600000);
const obs = (list: Partial<Metrics>[], score = 0) => list.map((over, h) => ({ asOf: at(h), state: 'Alive' as State, score, metrics: metrics(over) }));

describe('goldenHistory', () => {
  it('counts the current run, k of n and the latest check to change', () => {
    const wallets = (n: number) => ({ wallets: { h1: 1, h6: 1, h24: n } });
    const history = obs([wallets(m.watch.goldenWallets - 1), wallets(m.watch.goldenWallets - 1), wallets(m.watch.goldenWallets), {}, {}]);
    const result = goldenHistory(history, 's');
    expect(result.golden).toMatchObject({ now: 'pass', snapshots: 3, hours: 2, passed: 3, of: 5, changedAt: at(2).toISOString() });
    expect(result.checks.find((c) => c.key === 'wallets')).toMatchObject({ now: 'pass', passed: 3, of: 5 });
    expect(plain(result.text)).toMatch(/All four Golden checks pass since .* 3 snapshots over 2\.0h; they passed in 3 of 5/);
    expect(plain(result.text)).toMatch(/Latest change: wallet count started passing/);
  });

  it('treats a missing input as missing, not failed, and leaves it out of k of n', () => {
    const result = goldenHistory(obs([{}, { buyers24h: null }, {}]), 's');
    const buyers = result.checks.find((c) => c.key === 'buyers')!;
    expect(result.points[1].buyers).toBe('missing');
    expect(result.points[1].all).toBe('missing');
    expect(buyers).toMatchObject({ passed: 2, of: 2 });
    expect(result.golden).toMatchObject({ passed: 2, of: 2 });
  });

  it('reports a lost run and a token that never passed', () => {
    const lost = goldenHistory([...obs([{}, {}]), ...obs([{}], 1).map((o) => ({ ...o, asOf: at(2) }))], 's');
    expect(lost.golden.now).toBe('fail');
    expect(plain(lost.text)).toMatch(/Not Golden now: all four checks passed in 2 of 3 snapshots/);
    expect(plain(lost.text)).toMatch(/Zombie signals stopped passing/);
    const never = goldenHistory(obs([{ reserveUsd: 10 }, { reserveUsd: 10 }]), 's');
    expect(plain(never.text)).toMatch(/have not passed together in any of 2/);
    expect(plain(goldenHistory([], 's').text)).toMatch(/no history/);
  });

  it('keeps at most historyPoints points', () => {
    const many = obs(Array.from({ length: m.watch.historyPoints + 5 }, () => ({})));
    expect(goldenHistory(many, 's').points).toHaveLength(m.watch.historyPoints);
  });
});
