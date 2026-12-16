import { methodology as m } from '../../shared/methodology.ts';
import type { Metrics, Signal, State, StateCode, TokenRow } from '../../shared/types.ts';
import { entryHolds, flowEdge, twoWayShare } from '../lifecycle/flow.ts';
import { join, say, slot, type Slot, type Slots } from './render.ts';

/** Methodology constants every template may cite. */
export const constants: Slots = {
  signals_total: slot.count(m.signalCount),
  zombie_score: slot.count(m.zombieScore),
  min_trades: slot.count(m.minTrades24h),
  min_lifecycle_reserve: slot.usd(m.minLifecycleReserve),
  min_wallets: slot.count(m.expansionWallets),
  expansion_age: slot.count(m.expansionAgeHours),
  revival_rate: slot.x(m.revivalRate),
  decline_hold: slot.pct(1 - m.declineHoldRate),
  wallet_min_reserve: slot.usd(m.wallet.minReserve),
  exit_high: slot.pct(m.exit.high),
  exit_medium: slot.pct(m.exit.medium),
  zombie_share_high: slot.pct(m.zombieShareHigh),
  watch_score: slot.count(m.watchScore),
  curve_min: slot.count(m.curveMin),
  d1_min: slot.count(m.d1Min),
  version: slot.text(m.version),
  probe_usd: slot.usd(m.positionProbeUsd),
  golden_signals: slot.count(m.golden.maxSignals),
  golden_reserve: slot.usd(m.golden.minReserve),
  flow_edge: slot.pct(m.golden.flowEdge),
  flow_hours: slot.count(m.golden.flowHours),
  max_two_way: slot.pct(m.golden.maxTwoWay),
  entry_share: slot.pct(m.golden.entryShare),
  min_entries: slot.count(m.golden.minEntries),
  hold_conviction: slot.pct(m.golden.holdConviction),
  holder_growth: slot.pct(m.golden.holderGrowth),
  holder_hours: slot.count(m.golden.holderHours),
  golden_reserve_drop: slot.pct(m.golden.reserveDrop),
  standout_share: slot.pct(m.watch.standoutShare),
  fade_drop: slot.pct(m.forward.fadeReserveDrop),
  reserve_window: slot.count(m.reserveWindowHours),
  churn_moves: slot.count(m.durability.churnMoves),
  churn_hours: slot.count(m.durability.churnHours),
  settled_snapshots: slot.count(m.durability.settledSnapshots),
  settled_hours: slot.count(m.durability.settledHours),
};

/** Volume rates and wallet shares that the lifecycle rules read. */
export type RateMetrics = { volume: Pick<Metrics['volume'], 'h6' | 'h24'>; wallets: Pick<Metrics['wallets'], 'h6' | 'h24'> };

export function rates(metrics: RateMetrics) {
  const { volume, wallets } = metrics;
  const rate6 = volume.h6 != null ? volume.h6 / 6 : null;
  const rate24 = volume.h24 != null ? volume.h24 / 24 : null;
  const rateEarlier = volume.h24 != null && volume.h6 != null ? Math.max(0, volume.h24 - volume.h6) / 18 : null;
  return {
    rate6, rate24, rateEarlier,
    rateRatio: rate6 != null && rateEarlier ? rate6 / rateEarlier : null,
    /** The earlier 18h had no volume and the last 6h has some: a return from silence, where no ratio exists. */
    quietEarlier: rateEarlier === 0 && (rate6 ?? 0) > 0,
    rateChange: rate6 != null && rate24 ? rate6 / rate24 - 1 : null,
    walletShare: wallets.h6 != null && wallets.h24 ? wallets.h6 / wallets.h24 : null,
  };
}

/** The 6h hourly volume rate is at most `limit` (default `declineRate`) of the 24h rate. */
export function volumeDecay(metrics: RateMetrics, limit: number = m.declineRate) {
  const { rate6, rate24 } = rates(metrics);
  return !!rate24 && rate6 != null && rate6 <= limit * rate24;
}

/** Fired signals ordered by how far each value sits above its threshold. */
export const strongestHits = (signals: Signal[]) => signals.filter((signal) => signal.hit && signal.value != null)
  .sort((a, b) => b.value! / b.threshold - a.value! / a.threshold);

/** A clean-flow edge for text: a change, or "buys only" when no one-way wallet sold. */
const edgeSlot = (edge: number | null) => edge === Infinity ? slot.text('buys only') : slot.change(edge);

/** Golden evidence of an observation as template slots, docs/METHODOLOGY.md#golden-setup-and-confirmation. Empty without a read. */
export function goldenSlots(metrics: Metrics): Slots {
  const g = metrics.golden;
  if (!g) return {};
  const whole = g.complete || g.read === 'hold';
  return {
    flow_1h: whole ? edgeSlot(flowEdge(g.flow1h)) : null,
    flow_6h: whole ? edgeSlot(flowEdge(g.flow6h)) : null,
    two_way_share: whole ? slot.pct(twoWayShare(g.flow6h)) : null,
    entries: whole ? slot.count(g.entries.length) : null,
    entries_held: whole ? slot.count(g.entries.filter(entryHolds).length) : null,
    holder_change: slot.change(g.holderChange),
    holders_now: slot.count(g.holders),
    golden_reserve_change: g.read === 'hold' ? slot.change(g.reserveChange ?? null) : null,
    setup_at: slot.time(g.setupAt),
  };
}

export interface StateInput {
  code: StateCode;
  metrics: Metrics;
  score: number;
  signals: Signal[];
  previousState?: State | null;
  reserveChange?: number | null;
  /** 6h against 24h volume rate change in the token's previous observation. */
  previousRateChange?: number | null;
  /** Golden checks that failed at a confirmation: `signals`, `exit`, `read`, `entries` or `reserve`. */
  failed?: string[];
}

function stateSlots({ metrics, score, signals, previousState, reserveChange, previousRateChange, failed }: StateInput, short: boolean): Slots {
  const r = rates(metrics);
  const hits = strongestHits(signals);
  const evidence = (short ? hits.slice(0, 2) : hits).map((signal) => signal.evidence.charAt(0).toLowerCase() + signal.evidence.slice(1));
  const golden = goldenSlots(metrics);
  const base: Slots = { ...constants, ...golden, score: slot.count(score), reserve_usd: observedReserve(metrics.reserveUsd) };
  const failures = (failed ?? []).map((key) => say(`GFAIL_${key.toUpperCase()}`, 'golden_fail', base, '')).filter(Boolean);
  return {
    ...constants,
    ...golden,
    was: slot.text(previousState === 'Golden' ? 'Golden' : 'The Golden setup'),
    failed: slot.text((short ? failures.slice(0, 1) : failures).join('; ')),
    score: slot.count(score),
    trades_24h: slot.count(metrics.trades.h24),
    wallets_24h: slot.count(metrics.wallets.h24),
    reserve_usd: observedReserve(metrics.reserveUsd),
    evidence: slot.text(evidence.join(short ? ', ' : '; ')),
    rate_ratio: slot.x(r.rateRatio),
    volume_6h_quiet: slot.usd(r.quietEarlier ? metrics.volume.h6 : null),
    // A 6h window without volume reads as "no volume", not as a −100% rate.
    silent_trades_24h: slot.count(metrics.volume.h6 === 0 ? metrics.trades.h24 : null),
    rate_change: slot.change(r.rateChange),
    wallet_share: slot.pct(r.walletShare),
    previous_state: slot.text(previousState ?? null),
    reserve_drop: slot.pct(reserveChange == null ? null : Math.abs(reserveChange)),
    reserve_change: slot.change(reserveChange ?? null),
    previous_rate_change: slot.change(previousRateChange ?? null),
    buyers_24h: slot.count(metrics.buyers24h ?? null),
    sellers_24h: slot.count(metrics.sellers24h ?? null),
  };
}

/** Full reason for a state: stored with the observation and used as the transition reason. */
export const stateReason = (input: StateInput, seed: string) =>
  say(input.code, 'state_reason', stateSlots(input, false), seed) ?? say(input.code, 'state_reason', { ...constants }, seed) ?? '';

/** Code of an observation stored before codes were persisted. */
export function legacyCode(row: Pick<TokenRow, 'state' | 'metrics' | 'poolCreatedAt'>): StateCode {
  const { state, metrics } = row;
  if (state === 'Unknown') return metrics.reserveUsd == null || metrics.trades.h24 == null ? 'STATE_UNKNOWN_NO_DATA' : 'STATE_UNKNOWN_FEW_TRADES';
  if (state === 'Declining') {
    return volumeDecay(metrics) ? 'STATE_DECLINING_VOLUME' : 'STATE_DECLINING_RESERVE';
  }
  return `STATE_${state.toUpperCase()}` as StateCode;
}

/** Short reason for a Screener row. Falls back to the stored reason when an input is missing. */
export const stateShort = (row: TokenRow) => say(row.code, 'state_short', stateSlots({ ...row, code: row.code }, true), `${row.mint}|short`) ?? row.why;

const observedReserve = (reserve: number | null | undefined) => reserve != null && reserve > 0 && reserve < 0.01
  ? slot.text(`$${reserve.toLocaleString('en-US', { maximumSignificantDigits: 3 })}`)
  : slot.usd(reserve);

export type TransitionMetrics = Pick<Metrics, 'reserveUsd' | 'marketCapUsd' | 'fdvUsd'>
  & Parameters<typeof rates>[0] & { trades: Pick<Metrics['trades'], 'h24'> };

export function transitionDetail(from: State, to: State, at: string, reason: string,
  before: { at: string; metrics: TransitionMetrics; score: number } | null, after: { metrics: TransitionMetrics; score: number } | null) {
  const line = (code: string, slots: Slots = {}) => say(code, 'transition', { ...constants, ...slots }, at);
  const compare = (code: string, before: Slot | null, after: Slot | null) => line(code, { before, after });
  const reserve = after?.metrics.reserveUsd;
  return join([
    line('TRANS_STATE', { from: slot.text(from), to: slot.text(to), as_of: slot.time(at) }),
    reason,
    before && after ? line('TRANS_WINDOW', { before_at: slot.time(before.at) }) : line('TRANS_MISSING'),
    before && after && compare('TRANS_RESERVE', observedReserve(before.metrics.reserveUsd), observedReserve(reserve)),
    before && after && compare('TRANS_TRADES', slot.count(before.metrics.trades.h24), slot.count(after.metrics.trades.h24)),
    before && after && compare('TRANS_WALLETS', slot.count(before.metrics.wallets.h24), slot.count(after.metrics.wallets.h24)),
    before && after && compare('TRANS_SCORE', slot.count(before.score), slot.count(after.score)),
    before && after && compare('TRANS_RATE', slot.change(rates(before.metrics).rateChange), slot.change(rates(after.metrics).rateChange)),
    to === 'Alive' && reserve != null && reserve < m.minLifecycleReserve && line('TRANS_PRIOR_THIN_ALIVE'),
  ].filter((clause): clause is string => typeof clause === 'string' && clause.length > 0));
}

/** Remove retired wording at read time while preserving the recorded evidence. */
export function cleanArchivedEvidence(text: string): string {
  return text.replace(/\s*(?:Heuristic[ ·,]+)?manipulation\s+not\s+proven\.?/gi, '').trim();
}
