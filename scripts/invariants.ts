/**
 * Business invariants of the dashboard, written from docs/METHODOLOGY.md rather than from the classifier.
 * `pnpm test` runs them on synthetic and frozen inputs; `pnpm validate:snapshot` runs them on a stored snapshot.
 * Each check returns the problems it found; an empty list means the screen says what the data says.
 */
import { methodology as m } from '../shared/methodology.ts';
import { plain } from '../shared/marks.ts';
import type { ExitLevel, Metrics, Signal, State, StateCode, TokenRow, WatchGrade } from '../shared/types.ts';
import { forbidden } from '../server/copy/render.ts';

const ratio = (a: number | null | undefined, b: number | null | undefined) => (a == null || b == null || b <= 0 ? null : a / b);

/** Signal values exactly as the Zombie Detector table defines them. Concentration needs a trade sample, so a snapshot has none. */
export function oracleSignals(metrics: Metrics, ageHours: number | null): Record<Signal['key'], { value: number | null; hit: boolean }> {
  const { volume, trades, wallets, reserveUsd, buyers24h, sellers24h } = metrics;
  const perWallet = ratio(trades.h24, wallets.h24);
  const overlap = wallets.h24 && buyers24h != null && sellers24h != null ? Math.max(0, buyers24h + sellers24h - wallets.h24) / wallets.h24 : null;
  const turnover = ratio(volume.h24, reserveUsd);
  const recent = ratio(wallets.h6, wallets.h24);
  const recentVolume = ratio(volume.h6, volume.h24);
  const applies = ageHours != null && ageHours >= m.expansionAgeHours && recent != null && recentVolume != null && (wallets.h24 ?? 0) >= m.expansionWallets;
  return {
    repetition: { value: perWallet, hit: perWallet != null && perWallet >= m.signals.repetition },
    cycling: { value: overlap, hit: overlap != null && overlap >= m.signals.cycling },
    concentration: { value: null, hit: false },
    turnover: { value: turnover, hit: turnover != null && turnover >= m.signals.turnover },
    noExpansion: { value: applies ? recent : null, hit: applies && recent! >= m.signals.noExpansion && recentVolume! >= m.expansionVolume },
  };
}

export interface OracleInput {
  metrics: Metrics;
  previous: { state: State; code?: StateCode | null; metrics: Metrics | null; reserveHigh?: number | null } | null;
  /** Pool age at the snapshot in hours, null without a creation time. */
  ageHours: number | null;
  /** Snapshot time: a Golden setup needs a read made at it. */
  now?: number;
}

/** The state path of the Lifecycle states diagram and its exact-condition table, step by step. */
export function oracleState({ metrics, previous, ageHours, now }: OracleInput): { state: State; code: StateCode } {
  const { reserveUsd, trades, volume, wallets } = metrics;
  if (reserveUsd == null || trades.h24 == null) return { state: 'Unknown', code: 'STATE_UNKNOWN_NO_DATA' };
  if (trades.h24 === 0) return { state: 'Dormant', code: 'STATE_DORMANT' };
  if (reserveUsd < m.minLifecycleReserve) return { state: 'Unknown', code: 'STATE_UNKNOWN_THIN_RESERVE' };
  if (trades.h24 < m.minTrades24h) return { state: 'Unknown', code: 'STATE_UNKNOWN_FEW_TRADES' };
  const score = Object.values(oracleSignals(metrics, ageHours)).filter((signal) => signal.hit).length;
  if (score >= m.zombieScore) return { state: 'Zombie', code: 'STATE_ZOMBIE' };
  // Without a creation time the age is unknown, and every rule that needs an age stays off.
  const age = ageHours ?? 0;
  const hourly = (window: number | null, hours: number) => (window == null ? null : window / hours);
  const rate6 = hourly(volume.h6, 6);
  const rate24 = hourly(volume.h24, 24);
  const earlier = volume.h24 != null && volume.h6 != null ? Math.max(0, volume.h24 - volume.h6) / 18 : null;
  const recentWallets = ratio(wallets.h6, wallets.h24);
  // Without history only an earlier 18h with no volume shows a weak pool (v0.11).
  const weakBefore = previous ? previous.state === 'Dormant' || previous.state === 'Declining' : earlier === 0 && age >= m.revivalAgeHours;
  // An earlier 18h without volume followed by volume in the last 6h passes the rate condition: the ratio is unbounded.
  const rising = earlier === 0 ? (rate6 ?? 0) > 0 : earlier != null && rate6 != null && rate6 >= m.revivalRate * earlier;
  if (weakBefore && rising && (recentWallets ?? 0) >= m.revivalWallets && age >= m.revivalAgeHours) {
    return { state: 'Reviving', code: 'STATE_REVIVING' };
  }
  // The reserve is measured against its highest stored reading in reserveWindowHours, the previous reserve included (v0.11).
  const previousReserve = Math.max(previous?.reserveHigh ?? 0, previous?.metrics?.reserveUsd ?? 0);
  if (previousReserve && reserveUsd / previousReserve - 1 <= -m.reserveDrop) return { state: 'Declining', code: 'STATE_DECLINING_RESERVE' };
  const decayed = (x: Metrics, limit: number) => {
    const r6 = hourly(x.volume.h6, 6);
    const r24 = hourly(x.volume.h24, 24);
    return !!r24 && r6 != null && r6 <= limit * r24;
  };
  const confirmed = previous?.state === 'Declining' || (!!previous?.metrics && decayed(previous.metrics, m.declineRate));
  if (age >= m.declineAgeHours && decayed(metrics, m.declineRate) && confirmed) return { state: 'Declining', code: 'STATE_DECLINING_VOLUME' };
  if (previous?.state === 'Declining' && age >= m.declineAgeHours && decayed(metrics, m.declineHoldRate)) return { state: 'Declining', code: 'STATE_DECLINING_HOLD' };
  void rate24;
  // v0.14: Golden is a setup that holds at the next snapshot; the setup itself reads Alive.
  const g = metrics.golden;
  const checks = oracleGolden({ score, metrics });
  if (previous?.code === 'STATE_ALIVE_GOLDEN_SETUP' || (previous?.state === 'Golden' && previous.metrics?.golden)) {
    const held = g?.entries.filter((entry) => entry.boughtUsd > 0 && entry.soldUsd / entry.boughtUsd <= 1 - m.golden.holdConviction).length ?? 0;
    const ok = g?.read === 'hold' && g.complete && held >= m.golden.minEntries && g.reserveChange != null && g.reserveChange >= -m.golden.reserveDrop;
    return ok && checks.signals && checks.exit ? { state: 'Golden', code: 'STATE_GOLDEN' } : { state: 'Alive', code: 'STATE_ALIVE_GOLDEN_LOST' };
  }
  if (g?.read === 'setup' && now != null && Date.parse(g.readAt) >= now - 60000 && Object.values(checks).every(Boolean)) return { state: 'Alive', code: 'STATE_ALIVE_GOLDEN_SETUP' };
  return { state: 'Alive', code: 'STATE_ALIVE' };
}

const stateOfCode: Record<StateCode, State> = {
  STATE_UNKNOWN_NO_DATA: 'Unknown', STATE_UNKNOWN_THIN_RESERVE: 'Unknown', STATE_UNKNOWN_FEW_TRADES: 'Unknown', STATE_DORMANT: 'Dormant',
  STATE_ZOMBIE: 'Zombie', STATE_REVIVING: 'Reviving', STATE_DECLINING_RESERVE: 'Declining', STATE_DECLINING_VOLUME: 'Declining',
  STATE_DECLINING_HOLD: 'Declining', STATE_ALIVE: 'Alive', STATE_GOLDEN: 'Golden', STATE_ALIVE_GOLDEN_SETUP: 'Alive', STATE_ALIVE_GOLDEN_LOST: 'Alive',
};

/** Exit Capacity of the reference position, from the level limits alone. */
export function oracleProbe(reserve: number | null): ExitLevel {
  if (reserve == null || !Number.isFinite(reserve) || reserve <= 0) return 'Unknown';
  const share = m.positionProbeUsd / reserve;
  return share <= m.exit.high ? 'High' : share <= m.exit.medium ? 'Medium' : 'Low';
}

/** The six Golden checks of docs/METHODOLOGY.md#golden-setup-and-confirmation, from the stored evidence. */
export function oracleGolden(row: Pick<TokenRow, 'score' | 'metrics'>) {
  const { reserveUsd, golden: g } = row.metrics;
  const whole = !!g && (g.complete || g.read === 'hold');
  const edge = (flow: { buyUsd: number; sellUsd: number } | null | undefined) => flow && flow.buyUsd + flow.sellUsd > 0
    && flow.buyUsd >= (1 + m.golden.flowEdge) * flow.sellUsd;
  return {
    signals: row.score <= m.golden.maxSignals,
    exit: (reserveUsd ?? 0) >= m.golden.minReserve,
    flow: whole && !!edge(g!.flow1h) && !!edge(g!.flow6h),
    twoWay: whole && !!g!.flow6h && g!.flow6h.wallets > 0 && g!.flow6h.twoWay / g!.flow6h.wallets < m.golden.maxTwoWay,
    entries: whole && g!.entries.filter((entry) => entry.boughtUsd > 0 && entry.soldUsd / entry.boughtUsd <= 1 - m.golden.holdConviction).length >= m.golden.minEntries,
    holders: g?.holderChange != null && g.holderChange >= m.golden.holderGrowth,
  };
}

export const oracleWatchable = (row: Pick<TokenRow, 'state' | 'score'>) => row.state === 'Reviving' || row.state === 'Golden' || (row.state === 'Alive' && row.score <= m.watchScore);

export function oracleGrade(row: Pick<TokenRow, 'state' | 'score' | 'metrics'>): WatchGrade | null {
  if (!oracleWatchable(row)) return null;
  if (row.state === 'Golden') return 'Golden';
  return row.state === 'Reviving' ? 'Revival' : 'Clean';
}

/** One observation as a screen shows it: the score, the signals, the state and its code agree with the rules. */
export function rowProblems(row: TokenRow): string[] {
  const problems: string[] = [];
  const fired = row.signals.filter((signal) => signal.hit).length;
  if (fired !== row.score) problems.push(`score ${row.score} but ${fired} signals fired`);
  for (const signal of row.signals) {
    const parameter = signal.key === 'concentration' ? m.signals.concentration : m.signals[signal.key];
    if (signal.threshold !== parameter) problems.push(`${signal.key} threshold ${signal.threshold} is not the parameter ${parameter}`);
    if (signal.hit && (signal.value == null || signal.value < signal.threshold)) problems.push(`${signal.key} fired below its threshold`);
    if (!signal.hit && signal.value != null && signal.value >= signal.threshold && signal.key !== 'noExpansion') problems.push(`${signal.key} at its threshold did not fire`);
    if (!signal.evidence) problems.push(`${signal.key} has no evidence line`);
  }
  if (stateOfCode[row.code] !== row.state) problems.push(`code ${row.code} does not belong to ${row.state}`);
  const classified = row.code !== 'STATE_UNKNOWN_NO_DATA' && row.code !== 'STATE_UNKNOWN_THIN_RESERVE' && row.code !== 'STATE_UNKNOWN_FEW_TRADES' && row.code !== 'STATE_DORMANT';
  if (row.state === 'Zombie' && row.score < m.zombieScore) problems.push(`Zombie with ${row.score} signals`);
  if (classified && row.state !== 'Zombie' && row.score >= m.zombieScore) problems.push(`${row.state} with ${row.score} signals`);
  const { reserveUsd, trades } = row.metrics;
  if (row.state === 'Dormant' && trades.h24 !== 0) problems.push(`Dormant with ${trades.h24} trades in 24h`);
  if (classified && (reserveUsd == null || reserveUsd < m.minLifecycleReserve)) problems.push(`${row.state} below the reserve floor`);
  if (classified && (trades.h24 == null || trades.h24 < m.minTrades24h)) problems.push(`${row.state} below the trade floor`);
  if (!row.why.trim()) problems.push('empty reason');
  if (row.probe && row.probe.level !== oracleProbe(reserveUsd)) problems.push(`probe ${row.probe.level}, rule says ${oracleProbe(reserveUsd)}`);
  const grade = oracleGrade(row);
  if (row.trendingRank != null && !!row.lens !== !!grade) problems.push(grade ? 'watchable trending token without a lens' : 'lens on a token outside the watchlist');
  if (row.lens && row.lens.grade !== grade) problems.push(`grade ${row.lens.grade}, rule says ${grade}`);
  if (row.lens) {
    const golden = oracleGolden(row);
    for (const check of row.lens.checks) if (check.met !== golden[check.key]) problems.push(`Golden check ${check.key} reads ${check.met}`);
    if (!row.lens.reason.trim() || !row.lens.interest.trim()) problems.push('lens without reason or interest');
  }
  return problems;
}

/** Fields that must carry text whenever the object that holds them is served. */
const required = new Set(['why', 'reason', 'what', 'evidence', 'interest', 'headline', 'title', 'dek', 'bottomLine', 'whatHappened', 'whyItMatters']);

/** Every generated string in a payload: no empty slot, no forbidden wording, no broken spacing, no empty required field. */
export function textProblems(value: unknown, path = ''): string[] {
  if (typeof value === 'string') {
    const text = plain(value);
    const key = path.split('.').at(-1) ?? '';
    // Token names and symbols are CoinGecko data shown as given, not generated text.
    if (key === 'name' || key === 'symbol') return [];
    const problems: string[] = [];
    if (!text.trim()) return required.has(key) ? [`${path}: empty`] : [];
    // Only prose is checked: ids, URLs, mints, dates and enum values have no spaces.
    if (!/\s/.test(text.trim()) || /^(https?:|data:)/.test(text)) return [];
    if (/\bundefined\b|\bNaN\b|\bnull\b|\{\{|\}\}|Infinity/.test(text)) problems.push(`${path}: empty slot in "${text.slice(0, 90)}"`);
    if (forbidden.test(text)) problems.push(`${path}: forbidden wording in "${text.slice(0, 90)}"`);
    if (/ {2,}| [.,;:](?!\d)|\.\.(?!\.)|,,/.test(text)) problems.push(`${path}: broken spacing in "${text.slice(0, 90)}"`);
    return problems;
  }
  if (Array.isArray(value)) return value.flatMap((item, index) => textProblems(item, `${path}[${index}]`));
  if (value && typeof value === 'object') return Object.entries(value).flatMap(([key, item]) => textProblems(item, path ? `${path}.${key}` : key));
  return [];
}
