import { describe, expect, it } from 'vitest';
import { methodology as m } from '../shared/methodology.ts';
import { plain } from '../shared/marks.ts';
import type { Metrics, Signal, State, TokenLens, TokenRow } from '../shared/types.ts';
import { forbidden } from '../server/copy/render.ts';
import { classify, reserveBase, reserveBaseOf } from '../server/lifecycle/classify.ts';
import { stateMargins } from '../server/lifecycle/margins.ts';
import { durabilityLevel, inChurnWindow, stateDurability } from '../server/lifecycle/durability.ts';
import { moveCheck } from '../server/lifecycle/confirm.ts';
import { exitLevel, exitTrend } from '../server/exit.ts';
import { confirmation } from '../server/views/confirm.ts';
import { segmentFindings, segmentMoves, viewTotals } from '../server/views/segments.ts';
import { transitionMatrix } from '../server/views/pulse.ts';
import { withSample } from '../server/copy/watch.ts';

/**
 * Cross-module invariants of the analytic read: a sentence a screen prints must agree with the rule that decided the
 * state, name the sample its rate was counted in, and never contradict another block of the same page. Each block
 * guards a gap found in review of the recent history. Every input is synthetic and illustrative.
 */

const hour = 3600000;
const now = Date.parse('2026-12-14T12:00:00Z');
const iso = (t: number) => new Date(t).toISOString();
const text = (lines: (string | null | undefined)[]) => plain(lines.filter(Boolean).join(' '));

/** A pool where no Zombie signal fires: 2 trades per wallet, 25% on both sides, turnover 1×, 30% of wallets recent. */
const metrics = (volume6: number, volume24: number, reserve: number, wallets6 = 90): Metrics => ({
  priceUsd: 1, pricePath: [], priceChange24h: 0, marketCapUsd: 1e6, fdvUsd: 1e6, reserveUsd: reserve,
  volume: { m5: 0, h1: volume6 / 6, h6: volume6, h24: volume24 }, trades: { h1: 10, h6: 60, h24: 600 },
  buys24h: 300, sells24h: 300, wallets: { h1: 10, h6: wallets6, h24: 300 }, buyers24h: 180, sellers24h: 195,
});

/** 6h volume that gives a 6h ÷ 24h hourly rate of `ratio`. */
const at = (ratio: number, reserve = 50000) => metrics(24000 * ratio / 4, 24000, reserve);

describe('Margins agree with the classifier that decided the state', () => {
  // Every combination of rate, reserve drop, pool age and previous reading the classifier distinguishes.
  const ratios = [0.2, 0.45, 0.5, 0.6, 0.74, 0.75, 0.9, 1.2];
  const drops = [0, -0.1, -0.29, -0.3, -0.5];
  const previousStates: (State | null)[] = [null, 'Alive', 'Declining'];
  const previousRatios = [0.3, 1];
  const ages = [6, 30];
  const cases: { state: State; code: string; margins: ReturnType<typeof stateMargins>; label: string }[] = [];
  for (const ratio of ratios) for (const drop of drops) for (const previousState of previousStates) for (const previousRatio of previousRatios) for (const age of ages) {
    const high = 50000;
    const current = at(ratio, high * (1 + drop));
    const previous = previousState ? { state: previousState, reserveUsd: high, reserveHigh: high, metrics: at(previousRatio, high) } : null;
    const created = iso(now - age * hour);
    const result = classify(current, previous, created, now, 's');
    const margins = stateMargins({ state: result.state, metrics: current, score: result.score, reserveHigh: reserveBase(previous?.reserveHigh, previous?.reserveUsd), seed: 's' });
    cases.push({ state: result.state, code: result.code, margins, label: `ratio ${ratio} drop ${drop} prev ${previousState}/${previousRatio} age ${age}: ${result.code}` });
  }

  it('covers Alive, Declining by reserve, by volume and on hold', () => {
    const codes = new Set(cases.map((item) => item.code));
    for (const code of ['STATE_ALIVE', 'STATE_DECLINING_RESERVE', 'STATE_DECLINING_VOLUME', 'STATE_DECLINING_HOLD']) expect(codes, code).toContain(code);
  });

  it('never writes a rule past its cutoff as room away from it', () => {
    for (const { margins, label } of cases) {
      const nearest = margins.rows.find((row) => row.nearest);
      if (nearest?.past) expect(text(margins.text), label).not.toMatch(/of the cutoff away|of the cutoff above it/);
      for (const line of margins.text) expect(plain(line), label).not.toMatch(forbidden);
    }
  });

  it('Alive is never past any cutoff except a volume decay the classifier has not confirmed', () => {
    for (const { state, margins, label } of cases.filter((item) => item.state === 'Alive')) {
      const past = margins.rows.filter((row) => row.past).map((row) => row.key);
      expect(past.filter((key) => key !== 'decay'), label).toEqual([]);
      if (past.includes('decay')) expect(text(margins.text), label).toMatch(new RegExp(`${state} holds because the rule fires only when the previous reading met it too`));
    }
  });

  it('the reserve drop the margin reads is the drop the classifier read', () => {
    for (const { code, margins, label } of cases.filter((item) => item.state === 'Alive' || item.state === 'Declining')) {
      const drop = margins.rows.find((row) => row.key === 'drop');
      if (!drop) continue;
      // The reserve rule comes before the volume rules, so a past drop always means Declining by reserve.
      expect(drop.past, label).toBe(code === 'STATE_DECLINING_RESERVE');
    }
  });

  it('Declining by reserve names the reserve as what ends it, not the recovery rate it may already meet', () => {
    for (const { margins, label } of cases.filter((item) => item.code === 'STATE_DECLINING_RESERVE')) {
      expect(margins.rows.find((row) => row.nearest)?.key, label).toBe('drop');
      expect(text(margins.text), label).toMatch(/Declining rests on the reserve here/);
      expect(text(margins.text), label).not.toMatch(/Leaving Declining needs/);
    }
  });

  it('Declining by volume or on hold sits at or below the recovery rate', () => {
    for (const { margins, label } of cases.filter((item) => item.code === 'STATE_DECLINING_VOLUME' || item.code === 'STATE_DECLINING_HOLD')) {
      const recover = margins.rows.find((row) => row.key === 'recover')!;
      expect(recover.nearest, label).toBe(true);
      expect(recover.room!, label).toBeLessThanOrEqual(0);
    }
  });

  it('a Declining reading whose reserve history is missing never says it needs a rate it already has', () => {
    const result = stateMargins({ state: 'Declining', metrics: at(0.9), score: 0, reserveHigh: null, seed: 's' });
    expect(text(result.text)).toMatch(/already above the .* needed to leave Declining/);
    expect(text(result.text)).not.toMatch(/Leaving Declining needs/);
  });
});

describe('Margins read the same reserve base as the classifier', () => {
  const t = (hoursAgo: number) => new Date(now - hoursAgo * hour);
  it('takes the window high, and the previous reading even when it is older than the window', () => {
    // The token missed snapshots for 30h: the previous reading is outside the window, and the classifier still counts it.
    const history = [{ asOf: t(40), reserveUsd: 90000 }, { asOf: t(30), reserveUsd: 80000 }, { asOf: t(0), reserveUsd: 50000 }];
    expect(reserveBaseOf(history, t(0))).toBe(reserveBase(null, 80000));
    expect(reserveBaseOf(history, t(0))).toBe(80000);
  });
  it('prefers a higher reading inside the window and ignores the reading being classified', () => {
    const history = [{ asOf: t(20), reserveUsd: 120000 }, { asOf: t(1), reserveUsd: 70000 }, { asOf: t(0), reserveUsd: 500000 }];
    expect(reserveBaseOf(history, t(0))).toBe(reserveBase(120000, 70000));
  });
  it('a stored history replays to the stored Declining-by-reserve code', () => {
    const history = [{ asOf: t(30), reserveUsd: 80000 }];
    const base = reserveBaseOf(history, t(0));
    const result = classify(at(1, 50000), { state: 'Alive', reserveUsd: 80000, reserveHigh: null, metrics: at(1, 80000) }, iso(now - 100 * hour), now, 's');
    const margins = stateMargins({ state: result.state, metrics: at(1, 50000), score: result.score, reserveHigh: base, seed: 's' });
    expect(result.code).toBe('STATE_DECLINING_RESERVE');
    expect(margins.rows.find((row) => row.key === 'drop')?.past).toBe(true);
  });
});

describe('State Durability and the Token Screener chip count churn alike', () => {
  const moves = (hoursAgo: number[]) => hoursAgo.map((h, i) => ({ from: (i % 2 ? 'Declining' : 'Alive') as State, to: (i % 2 ? 'Alive' : 'Declining') as State, at: iso(now - h * hour) }));
  it('a move exactly churnHours old has left the window on both screens', () => {
    expect(inChurnWindow(now - m.durability.churnHours * hour, now)).toBe(false);
    expect(inChurnWindow(now - m.durability.churnHours * hour + 1, now)).toBe(true);
    expect(inChurnWindow(now + 1, now)).toBe(false);
  });
  it('gives the level the Screener computes from the same moves', () => {
    const list = moves([1, 5, m.durability.churnHours]);
    const history = [{ asOf: new Date(now - 30 * hour), state: 'Alive' as State }, { asOf: new Date(now), state: list[0].to }];
    const autopsy = stateDurability({ state: list[0].to, history, moves: list, base: null, asOf: iso(now), seed: 's' });
    const screener = durabilityLevel({
      state: list[0].to, observed: true, snapshots: 1, hours: 1,
      recentMoves: list.filter((move) => inChurnWindow(Date.parse(move.at), now)).length,
    });
    expect(autopsy.recentMoves).toBe(m.durability.churnMoves - 1);
    expect(autopsy.level).toBe(screener);
  });
});

describe('a move outcome is the state of the next stored reading', () => {
  const states: State[] = ['Alive', 'Declining', 'Zombie', 'Dormant', 'Reviving', 'Unknown'];
  it('for every pair of states and every next reading', () => {
    for (const from of states) for (const to of states) for (const next of [...states, null]) {
      if (from === to || from === 'Unknown' || to === 'Unknown') continue;
      const moveAt = now - 2 * hour;
      const history = [{ asOf: new Date(moveAt - hour), state: from }, { asOf: new Date(moveAt), state: to },
        ...(next ? [{ asOf: new Date(moveAt + 900000), state: next }] : [])];
      const result = stateDurability({ state: next ?? to, history, moves: [{ from, to, at: iso(moveAt) }], base: null, asOf: iso(now), seed: 's' });
      const expected = moveCheck(from, to, next);
      expect(result.move?.check, `${from}→${to}, next ${next}`).toBe(expected);
      // A data gap is pending, never held or reverted.
      if (next === 'Unknown' || !next) expect(result.move?.check).toBe('pending');
    }
  });
});

describe('every base rate names its sample', () => {
  it('State Durability counts all observed tokens over the stored history', () => {
    const moveAt = iso(now - hour);
    const history = [{ asOf: new Date(now - 2 * hour), state: 'Alive' as State }, { asOf: new Date(now - hour), state: 'Declining' as State }];
    const read = (n: number) => stateDurability({
      state: 'Declining', history, moves: [{ from: 'Alive', to: 'Declining', at: moveAt }],
      base: { held: Math.floor(n / 3), reverted: n - Math.floor(n / 3), onward: 0, pending: 4, since: iso(now - 48 * hour) }, asOf: iso(now), seed: 's',
    });
    const rich = read(2648);
    expect(rich.base).toMatchObject({ held: 882, read: 2648 });
    expect(text(rich.outcome)).toMatch(/Across all observed tokens and stored history since .*held at the next snapshot 882 of 2,?648 times/);
    // Pending moves are not read again: they never enter the denominator.
    expect(rich.base!.read).toBe(rich.base!.held + 2648 - 882);
    expect(text(read(m.confirmMin - 1).outcome)).toMatch(/Across all observed tokens, .*fewer than/);
  });

  it('Move confirmation names the view it counted, so it is never read against the Durability rate', () => {
    const checks = Array.from({ length: 49 }, (_, i) => ({ from: 'Alive' as State, to: 'Declining' as State, check: i < 44 ? 'held' as const : 'reverted' as const }));
    const since = new Date('2026-12-13T00:00:00Z');
    expect(text(confirmation(checks, since, 's', 'trending')!.text)).toMatch(/moves of CoinGecko trending tokens since .*44 held/);
    expect(text(confirmation(checks, since, 's', 'all')!.text)).toMatch(/moves of all observed tokens/);
    expect(text(confirmation(checks, since, 's', 'watch')!.text)).toMatch(/Snapshot Watchlist tokens/);
  });
});

describe('the transition matrix accounts for every token once', () => {
  const row = (mint: string, state: State) => ({ mint, state }) as TokenRow;
  it('HIST-02 keeps later entrants out of the matrix even if all of them are Zombie', () => {
    const earlier = [row('a', 'Alive'), row('b', 'Declining')];
    const current = new Map<string, State>([['a', 'Alive'], ['new', 'Zombie'], ['newer', 'Zombie']]);
    const matrix = transitionMatrix(earlier, current);
    expect(matrix.find(({ state }) => state === 'Alive')).toMatchObject({ n: 1, to: { Alive: 1 }, unread: 0 });
    expect(matrix.find(({ state }) => state === 'Declining')).toMatchObject({ n: 1, unread: 1 });
    expect(matrix.map(({ to }) => to.Zombie)).toEqual([0, 0]);
  });

  it('each row adds up to the tokens recorded in it, and Unknown is never a row', () => {
    const earlier = [row('a', 'Alive'), row('b', 'Alive'), row('c', 'Zombie'), row('d', 'Unknown'), row('e', 'Declining'), row('f', 'Zombie')];
    const current = new Map<string, State>([['a', 'Alive'], ['b', 'Unknown'], ['c', 'Dormant'], ['d', 'Alive'], ['e', 'Alive']]);
    const matrix = transitionMatrix(earlier, current);
    expect(matrix.map((item) => item.state)).not.toContain('Unknown');
    for (const item of matrix) expect(Object.values(item.to).reduce((a, b) => a + b, 0) + item.unread, item.state).toBe(item.n);
    expect(matrix.find((item) => item.state === 'Zombie')).toMatchObject({ n: 2, unread: 1 });
    expect(matrix.reduce((sum, item) => sum + item.n, 0)).toBe(earlier.filter((item) => item.state !== 'Unknown').length);
  });
});

describe('Exit over time changes only with the reserve', () => {
  const rank = { High: 3, Medium: 2, Low: 1, Unknown: 0 };
  it('holds the position fixed and names the direction its levels moved', () => {
    const reserves = [500, 2000, 2857, 5000, 10000, 10500, 40000, 1e6];
    for (const position of [null, 300, 1000, 20000]) for (const before of reserves) for (const reserveNow of reserves) {
      const trend = exitTrend(position, { at: iso(now - 3 * hour), reserveUsd: before }, reserveNow, 's')!;
      const label = `${position} ${before}→${reserveNow}`;
      expect(trend.positionUsd, label).toBe(position ?? m.positionProbeUsd);
      expect(trend.before.level, label).toBe(exitLevel(trend.positionUsd / before));
      expect(trend.now.level, label).toBe(exitLevel(trend.positionUsd / reserveNow));
      const words = plain(trend.text);
      if (rank[trend.now.level] < rank[trend.before.level]) expect(words, label).toMatch(/narrow/i);
      else if (rank[trend.now.level] > rank[trend.before.level]) expect(words, label).toMatch(/widen/i);
      else expect(words, label).not.toMatch(/narrow|widen/i);
      // A smaller reserve never reads a wider exit for the same position.
      if (reserveNow < before) expect(rank[trend.now.level], label).toBeLessThanOrEqual(rank[trend.before.level]);
    }
  });
});

describe('Lifecycle moves by segment compare with the whole view', () => {
  const token = (mint: string, sector: string) => ({ mint, sector, launchpad: 'Pump.fun' }) as TokenRow;
  it('counts Unclassified tokens in "across the view" while leaving them out of the comparison', () => {
    const rows = [
      ...Array.from({ length: 5 }, (_, i) => token(`m${i}`, 'Meme')), ...Array.from({ length: 5 }, (_, i) => token(`a${i}`, 'AI')),
      ...Array.from({ length: 10 }, (_, i) => token(`u${i}`, 'Unclassified')),
    ];
    const moves = [{ mint: 'm0', to: 'Zombie' as State }, { mint: 'm1', to: 'Declining' as State }, { mint: 'u0', to: 'Zombie' as State }, { mint: 'u1', to: 'Alive' as State }];
    const checks = moves.map((move) => ({ mint: move.mint, check: 'held' as const }));
    const segments = segmentMoves(rows, moves, checks, (row) => row.sector);
    expect(segments.map((row) => row.name)).not.toContain('Unclassified');
    const view = viewTotals(rows, moves, checks);
    expect(view).toEqual({ tokens: 20, moved: 4, zombie: 2, held: 4, read: 4 });
    const findings = segmentFindings(segments, 'sector', iso(now - 24 * hour), 's', view);
    expect(plain(findings.moved)).toMatch(/Meme tokens moved most often: 2 of 5 .*against 4 of 20 .*across the view/);
    expect(plain(findings.zombie)).toMatch(/against 2 of 20 .*across the view/);
  });
});

describe('a watch grade and the trade sample read now are shown together', () => {
  const signal = (key: Signal['key'], hit: boolean, value: number | null): Signal => ({ key, label: key, value, threshold: 0, hit, evidence: '' });
  const lens = (grade: TokenLens['grade']): TokenLens => ({
    grade, reason: 'Alive with 0 of 5 Zombie signals.', checks: [], interest: '', standouts: [], listed: grade != null, trending: true,
  });
  const sample = (top: number) => [
    signal('repetition', false, 2), signal('cycling', false, 0.2), signal('concentration', top >= m.signals.concentration, top),
    signal('turnover', false, 1), signal('noExpansion', false, 0.3),
  ];
  it('a Clean or Golden grade with a concentrated sample names the top-5 share', () => {
    for (const grade of ['Clean', 'Golden', 'Revival'] as const) {
      const result = withSample(lens(grade), sample(0.91), 's');
      expect(result.grade).toBe(grade);
      expect(plain(result.reason)).toMatch(new RegExp(`The ${grade} grade reads the snapshot.*five busiest wallets made 91% of volume.*1 of 5 signals`));
    }
  });
  it('adds nothing below the cutoff, without a sample, or without a grade', () => {
    expect(withSample(lens('Clean'), sample(0.5), 's').reason).toBe(lens('Clean').reason);
    expect(withSample(lens('Clean'), null, 's').reason).toBe(lens('Clean').reason);
    expect(withSample(lens(null), sample(0.91), 's').reason).toBe(lens(null).reason);
  });
});
