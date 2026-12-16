import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { methodology as m } from '../shared/methodology.ts';
import type { ExitLevel, FlowLevel, ForwardSummary, Metrics, State } from '../shared/types.ts';
import { probeExit } from './exit.ts';

/**
 * Forward test, docs/VALIDATION_FORWARD.md#forward-test. A lock is the states of one snapshot, written to the repository
 * before anyone can know what happens next. The grader reads the same pools again after each horizon and compares.
 */

export const forwardDir = fileURLToPath(new URL('../validation/forward/', import.meta.url));

export interface LockToken {
  mint: string;
  pool: string;
  symbol: string;
  trending: boolean;
  poolCreatedAt: string | null;
  state: State;
  code: string;
  score: number;
  metrics: Metrics;
  /** Rules F2: the Liquidity Flow at the lock, the main-pool reserve against the snapshot about `liquidityFlow.hours` earlier. */
  flow?: { level: FlowLevel; change: number | null; lp: 'added' | 'removed' | null; hours: number | null };
}

export interface Lock {
  id: string;
  snapshotAsOf: string;
  lockedAt: string;
  methodology: string;
  rules: string;
  tokens: LockToken[];
}

export interface GradeToken {
  mint: string;
  /** Null when CoinGecko did not return the pool: counted as not re-read, never as faded. */
  reserveUsd: number | null;
  trades24h: number | null;
  volume24h: number | null;
  state: State | null;
  code: string | null;
}

export interface Grade {
  lock: string;
  horizon: number;
  gradedAt: string;
  /** Real hours between the locked snapshot and the grade. */
  hours: number;
  methodology: string;
  tokens: GradeToken[];
}

/** Outcome by the pre-registered rule. Null when the pool was not re-read. */
export function faded(locked: LockToken, graded: GradeToken | undefined): boolean | null {
  if (!graded || (graded.reserveUsd == null && graded.trades24h == null)) return null;
  if (graded.trades24h === 0) return true;
  if (graded.reserveUsd == null) return null;
  if (graded.reserveUsd < m.minLifecycleReserve) return true;
  const before = locked.metrics.reserveUsd;
  return before != null && before > 0 && graded.reserveUsd <= before * (1 - m.forward.fadeReserveDrop);
}

const logFactorial = (() => {
  const cache = [0];
  return (n: number) => {
    for (let i = cache.length; i <= n; i++) cache[i] = cache[i - 1] + Math.log(i);
    return cache[n];
  };
})();

/**
 * One-sided Fisher exact test on [[a, b], [c, d]]: the chance of at least `a` in the first cell with the margins fixed.
 * Rows are the tested group and the comparison group, columns faded and not faded.
 */
export function fisherGreater(a: number, b: number, c: number, d: number): number {
  const row1 = a + b, row2 = c + d, col1 = a + c, n = row1 + row2;
  const lp = (x: number) => logFactorial(row1) + logFactorial(row2) + logFactorial(col1) + logFactorial(n - col1)
    - logFactorial(n) - logFactorial(x) - logFactorial(row1 - x) - logFactorial(col1 - x) - logFactorial(row2 - col1 + x);
  let p = 0;
  for (let x = a; x <= Math.min(row1, col1); x++) p += Math.exp(lp(x));
  return Math.min(1, p);
}

const lockStates: State[] = ['Alive', 'Declining', 'Zombie', 'Reviving', 'Dormant'];
/** Rules F2 also report Golden, which did not exist when F1 was written. */
const lockStatesF2: State[] = ['Golden', ...lockStates];
const gradeStates: State[] = ['Golden', 'Alive', 'Declining', 'Zombie', 'Reviving', 'Dormant', 'Unknown'];
/** Pre-registered hypotheses: this state faded more often than Alive. */
const hypotheses: { id: string; state: State }[] = [{ id: 'H1', state: 'Zombie' }, { id: 'H2', state: 'Declining' }];
/** Rules F2, pre-registered: this Liquidity Flow level faded more often than Steady. */
const flowHypotheses: { id: string; level: FlowLevel }[] = [{ id: 'H3', level: 'Outflow' }, { id: 'H4', level: 'Inflow' }];
const flowRows: (FlowLevel | 'LP removed')[] = ['Inflow', 'Steady', 'Outflow', 'LP removed'];

/** Pool age at the lock, in hours; null without a creation time. */
const ageAtLock = (token: LockToken, lock: Lock) =>
  token.poolCreatedAt ? (Date.parse(lock.snapshotAsOf) - Date.parse(token.poolCreatedAt)) / 3600000 : null;
const probe = (token: LockToken) => probeExit(token.metrics.reserveUsd).level;
/** Wallet Check risk readings a locked token can carry without a wallet: state, flow, LP and a positionProbeUsd position. */
const walletRisk = (token: LockToken) => token.state === 'Zombie' || token.state === 'Declining' || token.flow?.level === 'Outflow' || token.flow?.lp === 'removed' || probe(token) === 'Low';
const walletClear = (token: LockToken) => (token.state === 'Golden' || token.state === 'Alive' || token.state === 'Reviving')
  && (token.flow?.level === 'Steady' || token.flow?.level === 'Inflow') && !token.flow?.lp && (probe(token) === 'High' || probe(token) === 'Medium');

/**
 * Rules F3, pre-registered in docs/VALIDATION_FORWARD.md#rules-f3: each test says the `group` faded more often than `base`.
 * Every group reads only fields an F2 lock already carries, so the lock format does not change.
 */
export const markerHypotheses: { id: string; label: string; against: string; group: (token: LockToken, lock: Lock) => boolean; base: (token: LockToken, lock: Lock) => boolean }[] = [
  { id: 'H5', label: 'LP removed', against: 'Steady', group: (t) => t.flow?.lp === 'removed', base: (t) => t.flow?.level === 'Steady' && !t.flow.lp },
  { id: 'H6', label: 'Exit Low', against: 'Exit High', group: (t) => t.state !== 'Dormant' && probe(t) === 'Low', base: (t) => t.state !== 'Dormant' && probe(t) === 'High' },
  { id: 'H7', label: 'Alive', against: 'Golden', group: (t) => t.state === 'Alive', base: (t) => t.state === 'Golden' },
  { id: 'H8', label: 'Wallet risk', against: 'Wallet clear', group: (t) => t.state !== 'Dormant' && walletRisk(t), base: (t) => !walletRisk(t) && walletClear(t) },
  { id: 'H9', label: 'Alive <24h', against: 'Alive 24h+', group: (t, l) => t.state === 'Alive' && (ageAtLock(t, l) ?? Infinity) < 24, base: (t, l) => t.state === 'Alive' && (ageAtLock(t, l) ?? -Infinity) >= 24 },
];
const preF3 = new Set(['F1', 'F2']);

const exitRank: Record<ExitLevel, number> = { High: 3, Medium: 2, Low: 1, Unknown: 0 };

/** Matrix, fade rates and hypothesis tests of one graded lock. */
export function summarize(lock: Lock, grade: Grade): ForwardSummary {
  const graded = new Map(grade.tokens.map((token) => [token.mint, token]));
  const f2 = lock.rules !== 'F1';
  const rows = (f2 ? lockStatesF2 : lockStates).map((state) => {
    const tokens = lock.tokens.filter((token) => token.state === state);
    const to = Object.fromEntries(gradeStates.map((s) => [s, 0])) as Record<State, number>;
    let read = 0, fade = 0, narrowed = 0, exitRead = 0;
    for (const token of tokens) {
      const g = graded.get(token.mint);
      const outcome = faded(token, g);
      if (outcome == null) continue;
      read++;
      if (outcome) fade++;
      if (g!.state) to[g!.state]++;
      const before = probeExit(token.metrics.reserveUsd).level;
      const after = probeExit(g!.reserveUsd).level;
      if (before !== 'Unknown' && after !== 'Unknown') {
        exitRead++;
        if (exitRank[after] < exitRank[before]) narrowed++;
      }
    }
    return { state, locked: tokens.length, read, unread: tokens.length - read, faded: fade, to, exitNarrowed: narrowed, exitRead };
  });
  const alive = rows.find((row) => row.state === 'Alive')!;
  const ageBreakdown: ForwardSummary['ageBreakdown'] = rows.flatMap(({ state }) => {
    const bands = (['under24h', 'atLeast24h', 'unknown'] as const).map((age) => ({
      state, age, locked: 0, read: 0, faded: 0,
    }));
    for (const token of lock.tokens.filter((item) => item.state === state)) {
      const age = ageAtLock(token, lock);
      const band = age == null || !Number.isFinite(age) || age < 0 ? bands[2] : age < 24 ? bands[0] : bands[1];
      band.locked++;
      const outcome = faded(token, graded.get(token.mint));
      if (outcome == null) continue;
      band.read++;
      if (outcome) band.faded++;
    }
    return bands;
  });
  const flows = f2 ? flowRows.map((level) => {
    const tokens = lock.tokens.filter((token) => level === 'LP removed' ? token.flow?.lp === 'removed' : token.flow?.level === level);
    let read = 0, fade = 0;
    for (const token of tokens) {
      const outcome = faded(token, graded.get(token.mint));
      if (outcome == null) continue;
      read++;
      if (outcome) fade++;
    }
    return { level, locked: tokens.length, read, faded: fade };
  }) : undefined;
  const steady = flows?.find((row) => row.level === 'Steady');
  const flowTests = flows && steady ? flowHypotheses.map(({ id, level }) => {
    const row = flows.find((item) => item.level === level)!;
    const p = row.read && steady.read
      ? fisherGreater(row.faded, row.read - row.faded, steady.faded, steady.read - steady.faded) : null;
    return { id, level, against: 'Steady' as FlowLevel, k: row.faded, n: row.read, baseK: steady.faded, baseN: steady.read, p, supported: p != null && p < m.forward.alpha };
  }) : undefined;
  const fadeOf = (keep: (token: LockToken) => boolean) => {
    let read = 0, fade = 0;
    for (const token of lock.tokens.filter(keep)) {
      const outcome = faded(token, graded.get(token.mint));
      if (outcome == null) continue;
      read++;
      if (outcome) fade++;
    }
    return { read, fade };
  };
  const markerTests = preF3.has(lock.rules) ? undefined : markerHypotheses.map(({ id, label, against, group, base }) => {
    const a = fadeOf((token) => group(token, lock));
    const b = fadeOf((token) => base(token, lock));
    const p = a.read && b.read ? fisherGreater(a.fade, a.read - a.fade, b.fade, b.read - b.fade) : null;
    return { id, label, against, k: a.fade, n: a.read, baseK: b.fade, baseN: b.read, p, supported: p != null && p < m.forward.alpha };
  });
  return {
    ...(flows ? { flows, flowTests } : {}),
    ...(markerTests ? { markerTests } : {}),
    lock: lock.id, snapshotAsOf: lock.snapshotAsOf, horizon: grade.horizon, hours: grade.hours, gradedAt: grade.gradedAt,
    methodology: lock.methodology, rules: lock.rules,
    rows, ageBreakdown,
    tests: hypotheses.map(({ id, state }) => {
      const row = rows.find((item) => item.state === state)!;
      const p = row.read && alive.read
        ? fisherGreater(row.faded, row.read - row.faded, alive.faded, alive.read - alive.faded) : null;
      return { id, state, against: 'Alive' as State, k: row.faded, n: row.read, baseK: alive.faded, baseN: alive.read, p, supported: p != null && p < m.forward.alpha };
    }),
  };
}

const readJson = <T>(path: string): T => JSON.parse(readFileSync(path, 'utf8')) as T;

export function readLocks(): Lock[] {
  const dir = `${forwardDir}locks`;
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((name) => name.endsWith('.json')).sort().map((name) => readJson<Lock>(`${dir}/${name}`));
}

export function readGrades(): Grade[] {
  const dir = `${forwardDir}grades`;
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((name) => name.endsWith('.json')).sort().map((name) => readJson<Grade>(`${dir}/${name}`));
}

/** Every graded lock, newest lock first and shorter horizon first. Missing files mean an empty list, never an error. */
export function forwardResults(): {
  locks: { id: string; snapshotAsOf: string; tokens: number; states: { state: State; count: number }[]; due: number[]; flows: Partial<Record<FlowLevel, number>> | null }[];
  graded: ForwardSummary[];
} {
  try {
    const locks = readLocks();
    const grades = readGrades();
    const graded = grades.flatMap((grade) => {
      const lock = locks.find((item) => item.id === grade.lock);
      return lock ? [summarize(lock, grade)] : [];
    }).sort((a, b) => b.snapshotAsOf.localeCompare(a.snapshotAsOf) || a.horizon - b.horizon);
    return {
      locks: locks.map((lock) => ({
        id: lock.id, snapshotAsOf: lock.snapshotAsOf, tokens: lock.tokens.length,
        states: lockStatesF2.map((state) => ({ state, count: lock.tokens.filter((token) => token.state === state).length })).filter((item) => item.count),
        due: m.forward.horizons.filter((h) => !grades.some((g) => g.lock === lock.id && g.horizon === h)),
        flows: lock.rules === 'F1' ? null : lock.tokens.reduce<Partial<Record<FlowLevel, number>>>((acc, token) => {
          const level = token.flow?.level ?? 'Unknown';
          acc[level] = (acc[level] ?? 0) + 1;
          return acc;
        }, {}),
      })).reverse(),
      graded,
    };
  } catch {
    return { locks: [], graded: [] };
  }
}
