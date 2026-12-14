import { describe, expect, it } from 'vitest';
import { methodology as m } from '../shared/methodology.ts';
import type { GoldenHistory, Metrics, MoveQuestions, PoolActivity, Signal, State, StateDurability, StateMargins, StructureRead, StructureWindow } from '../shared/types.ts';
import { answerCards, basisVerdict, holdVerdict, type AnswerInput } from '../server/lifecycle/answer.ts';
import { stateMargins } from '../server/lifecycle/margins.ts';

/** Answer cards, docs/METHODOLOGY.md#answer-cards. Synthetic, illustrative inputs. */
const plain = (text: string | null | undefined) => (text ?? '').replace(/[⁠-⁤]/g, '');
const metrics = (over: Partial<Metrics> = {}): Metrics => ({
  priceUsd: 1, pricePath: [], priceChange24h: 0, marketCapUsd: 1, fdvUsd: 1, reserveUsd: 100000,
  volume: { m5: 0, h1: 0, h6: 6, h24: 24 }, trades: { h1: 1, h6: 10, h24: 100 }, buys24h: 50, sells24h: 50,
  wallets: { h1: 5, h6: 30, h24: 50 }, buyers24h: 20, sellers24h: 20, ...over,
});
const durability = (over: Partial<StateDurability> = {}): StateDurability => ({
  level: 'Holding', state: 'Alive', since: '2026-12-13T16:00:00.000Z', snapshots: 4, hours: 1, taken: 4, recentMoves: 1,
  move: { from: 'Declining', to: 'Alive', at: '2026-12-13T16:00:00.000Z', check: 'held', next: null, later: null },
  base: { held: 40, read: 50, since: '2026-12-12T16:00:00.000Z' }, text: [], outcome: [], ...over,
});
const window = (over: Partial<StructureWindow> = {}): StructureWindow => ({
  label: 'Sample', from: '2026-12-13T16:00:00.000Z', to: '2026-12-13T17:00:00.000Z', trades: 300, wallets: 120, volumeUsd: 1000,
  top5Share: 0.3, twoSidedWallets: 10, twoSidedShare: 0.2, oneWayWallets: 0, oneWayShare: 0, examples: [], ...over,
});
const structure = (windows: StructureWindow[] = [window()]): StructureRead => ({
  rows: [], sample: { coverage: 'sample', moveAt: null, windows, comparable: false }, material: null, materialSource: null, lead: null, note: null, brief: null, text: [],
});
const pools = (verdict: PoolActivity['verdict'] = 'held'): PoolActivity => ({
  pools: [
    { pool: 'a', dex: 'X', main: true, reserveUsd: 1, before: 90, after: 10, shareBefore: 0.9, shareAfter: 0.2, series: [] },
    { pool: 'b', dex: 'Y', main: false, reserveUsd: 1, before: 10, after: 40, shareBefore: 0.1, shareAfter: 0.8, series: [] },
  ],
  window: { split: '', move: true, hours: 10, totalBefore: 100, totalAfter: 50, cut: '', archived: false },
  verdict, mainChange: null, totalChange: null, depth: null, text: [], brief: null,
} as unknown as PoolActivity);
const run = { now: 'fail', since: null, snapshots: 0, hours: null, passed: 0, of: 10, changedAt: null } as const;
const golden = (now: 'pass' | 'fail' = 'fail'): GoldenHistory => ({ points: [], checks: [], golden: { ...run, now, passed: now === 'pass' ? 10 : 0 }, text: [] } as unknown as GoldenHistory);
const signal = (key: Signal['key'], hit: boolean, value = 1, threshold = 1): Signal => ({ key, label: key, value, threshold, hit, evidence: `${key} evidence` });

function input(over: Partial<AnswerInput> & { state?: State } = {}): AnswerInput {
  const state = over.state ?? 'Alive';
  const base: AnswerInput = {
    ticker: 'TEST', state, code: `STATE_${state.toUpperCase()}`, reason: 'Stored reason.', metrics: metrics(), signals: [], score: 0, sampleScore: 0,
    durability: durability({ state }), baseTally: null,
    margins: stateMargins({ state, metrics: metrics(), score: 0, reserveHigh: 100000, seed: 's' }),
    questions: null, pools: pools(), structure: structure(), golden: golden(), exit: { level: 'Low', share: 0.8, before: null, probe: 'High' },
    reserveBefore: null, seed: 's',
  };
  return { ...base, ...over };
}
const margins = (state: State, over: Partial<Metrics>, score = 0, reserveHigh: number | null = 100000): StateMargins =>
  stateMargins({ state, metrics: metrics(over), score, reserveHigh, seed: 's' });

describe('Hold verdict', () => {
  it('reads Unknown as not readable, before anything else', () => {
    expect(holdVerdict(input({ state: 'Unknown', durability: durability({ level: 'Unknown' }) })).verdict).toBe('Not readable');
  });

  it('reads a run with no later snapshot as too early, and a churning token as flipping', () => {
    expect(holdVerdict(input({ durability: durability({ level: 'New', snapshots: 0 }) })).verdict).toBe('Too early');
    expect(holdVerdict(input({ durability: durability({ level: 'Unsettled', recentMoves: m.durability.churnMoves }) })).verdict).toBe('Flipping');
  });

  it('is at the edge when the nearest rule has less than answer.edgeRoom of its cutoff left', () => {
    // 6h rate at 0.55 of 24h: room (0.55 - 0.5) / 0.5 = 10% < edgeRoom.
    const close = margins('Alive', { volume: { m5: 0, h1: 0, h6: 6 * 0.55, h24: 24 } });
    expect(holdVerdict(input({ margins: close })).code).toBe('HOLD_EDGE_RULE');
    // 6h rate at 0.9 of 24h: room 80%; the reserve is at its high: room 100%.
    const clear = margins('Alive', { volume: { m5: 0, h1: 0, h6: 6 * 0.9, h24: 24 } });
    expect(holdVerdict(input({ margins: clear })).verdict).toBe('Holding');
    expect(holdVerdict(input({ margins: clear, durability: durability({ level: 'Settled' }) })).verdict).toBe('Settled');
  });

  it('reads Declining at the edge only when the rate is a small shortfall from leaving', () => {
    const near = margins('Declining', { volume: { m5: 0, h1: 0, h6: 6 * 0.6, h24: 24 } });
    const far = margins('Declining', { volume: { m5: 0, h1: 0, h6: 0, h24: 24 } });
    expect(holdVerdict(input({ state: 'Declining', margins: near, durability: durability({ state: 'Declining' }) })).verdict).toBe('At the edge');
    expect(holdVerdict(input({ state: 'Declining', margins: far, durability: durability({ state: 'Declining' }) })).verdict).toBe('Holding');
  });

  it('reads Zombie at the edge when the trade sample counts fewer signals than the minimum', () => {
    const zombie = { state: 'Zombie' as State, score: m.zombieScore, margins: margins('Zombie', {}, m.zombieScore), durability: durability({ state: 'Zombie' }) };
    expect(holdVerdict(input({ ...zombie, sampleScore: m.zombieScore - 1 })).code).toBe('HOLD_EDGE_SAMPLE');
    expect(holdVerdict(input({ ...zombie, sampleScore: m.zombieScore })).verdict).toBe('Holding');
    expect(holdVerdict(input({ ...zombie, sampleScore: null })).verdict).toBe('Holding');
  });

  it('reads Alive one signal short of Zombie at the edge', () => {
    const score = m.zombieScore - 1;
    const result = holdVerdict(input({ score, margins: margins('Alive', { volume: { m5: 0, h1: 0, h6: 6 * 0.9, h24: 24 } }, score) }));
    expect(result.verdict).toBe('At the edge');
  });
});

describe('Basis verdict', () => {
  it('names an emptied pool from a CoinGecko removal or the thin-reserve rule first', () => {
    const removed = { rows: [{ key: 'reserve', code: 'ASK_RES_REMOVED' }], lead: null } as unknown as MoveQuestions;
    expect(basisVerdict(input({ questions: removed, score: 4 })).verdict).toBe('Pool emptied');
    expect(basisVerdict(input({ state: 'Unknown', code: 'STATE_UNKNOWN_THIN_RESERVE' })).code).toBe('BASIS_EMPTIED_THIN');
    expect(basisVerdict(input({ state: 'Unknown', code: 'STATE_UNKNOWN_FEW_TRADES' })).verdict).toBe('Not readable');
  });

  it('puts no trading, then a Zombie score, then a pool shift before the trade sample', () => {
    expect(basisVerdict(input({ state: 'Dormant', metrics: metrics({ trades: { h1: 0, h6: 0, h24: 0 } }) })).verdict).toBe('No trading');
    expect(basisVerdict(input({ score: m.zombieScore, pools: pools('moved_out') })).verdict).toBe('Same wallets churn');
    expect(basisVerdict(input({ pools: pools('moved_out'), structure: structure([window({ top5Share: 0.99 })]) })).code).toBe('BASIS_MOVED_OUT');
  });

  it('reads few wallets only on a sample of at least structure.compareMinTrades trades', () => {
    const narrow = window({ top5Share: m.signals.concentration });
    expect(basisVerdict(input({ structure: structure([narrow]) })).verdict).toBe('Few wallets');
    expect(basisVerdict(input({ structure: structure([{ ...narrow, trades: m.structure.compareMinTrades - 1 }]) })).verdict).toBe('Mixed');
    // A split sample reads the side after the move.
    const split = structure([window({ label: 'Before move', top5Share: 0.99 }), window({ label: 'After move', top5Share: 0.2 })]);
    expect(basisVerdict(input({ structure: split, golden: golden('pass') })).verdict).toBe('Broad');
  });
});

describe('answerCards', () => {
  it('writes the headline, the change line and the counted base rate', () => {
    const answer = answerCards(input({ golden: golden('pass') }));
    expect(plain(answer.headline)).toBe('$TEST reads Alive: holding, on broad trading.');
    expect(plain(answer.hold.change)).toMatch(/^Changes if /);
    expect(plain(answer.hold.often[0])).toBe('Declining → Alive held at the next snapshot 40 of 50 times, all observed tokens since 2026-12-12 16:00 UTC.');
    expect(plain(answer.basis.position)).toBe(`$1K position: Exit High. Top holder: Exit Low, 80% of the reserve. Estimate by reserve.`);
    expect(answer.hold.tone).toBe('neutral');
    expect(answer.basis.tone).toBe('firm');
  });

  it('withholds the base rate below confirmMin moves read again', () => {
    const answer = answerCards(input({ durability: durability({ base: { held: 2, read: m.confirmMin - 1, since: null } }) }));
    expect(plain(answer.hold.often[0])).toMatch(/under the 10 needed for a count/);
  });

  it('names the strongest fired signal for Zombie and the missing input for Unknown', () => {
    const signals = [signal('turnover', true, 30, 10), signal('cycling', true, 0.6, 0.5), signal('repetition', true, 6, 5), signal('noExpansion', false)];
    const zombie = answerCards(input({ state: 'Zombie', score: 3, signals, margins: margins('Zombie', {}, 3), durability: durability({ state: 'Zombie' }) }));
    expect(plain(zombie.hold.change)).toBe('Leaves Zombie when fewer than 3 signals fire; the strongest, turnover, is at 3.0× its threshold.');
    expect(plain(zombie.basis.text)).toBe('Turnover evidence; cycling evidence; repetition evidence.');
    const unknown = answerCards(input({ state: 'Unknown', code: 'STATE_UNKNOWN_FEW_TRADES', metrics: metrics({ trades: { h1: 0, h6: 1, h24: 1 } }), durability: durability({ level: 'Unknown' }) }));
    expect(plain(unknown.hold.change)).toBe('Classified once 24h trades reach 10; it has 1.');
    expect(unknown.hold.run).toBeNull();
  });

  it('prints a reserve under one cent in full, never as $0', () => {
    const answer = answerCards(input({ state: 'Unknown', code: 'STATE_UNKNOWN_THIN_RESERVE', metrics: metrics({ reserveUsd: 0.00124 }), durability: durability({ level: 'Unknown' }) }));
    expect(plain(answer.basis.text)).toMatch(/reads \$0\.00124, below \$1K/);
  });

  it('reads Reviving by where the next snapshot went, not by held', () => {
    const answer = answerCards(input({
      state: 'Reviving', durability: durability({ state: 'Reviving', move: { from: 'Declining', to: 'Reviving', at: '2026-12-13T16:00:00.000Z', check: 'onward', next: null, later: null }, base: { held: 1, read: 20, since: null } }),
      baseTally: { held: 1, reverted: 9, onward: 10, pending: 0, since: null },
      margins: margins('Reviving', { volume: { m5: 0, h1: 0, h6: 20, h24: 24 }, wallets: { h1: 5, h6: 40, h24: 50 } }),
    }));
    expect(plain(answer.hold.often[0])).toMatch(/read Reviving again 1 of 20 times, moved on 10 and went back 9/);
  });
});
