import { methodology as m } from '../../shared/methodology.ts';
import type { Metrics, Signal, State, StateCode, TokenRow } from '../../shared/types.ts';
import { say, slot, type Slots } from './render.ts';

/** Methodology constants every template may cite. */
export const constants: Slots = {
  signals_total: slot.count(m.signalCount),
  zombie_score: slot.count(m.zombieScore),
  min_trades: slot.count(m.minTrades24h),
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
};

/** Volume rates and wallet shares that the lifecycle rules read. */
export function rates(metrics: Metrics) {
  const { volume, wallets } = metrics;
  const rate6 = volume.h6 != null ? volume.h6 / 6 : null;
  const rate24 = volume.h24 != null ? volume.h24 / 24 : null;
  const rateEarlier = volume.h24 != null && volume.h6 != null ? Math.max(0, volume.h24 - volume.h6) / 18 : null;
  return {
    rate6, rate24, rateEarlier,
    rateRatio: rate6 != null && rateEarlier ? rate6 / rateEarlier : null,
    rateChange: rate6 != null && rate24 ? rate6 / rate24 - 1 : null,
    walletShare: wallets.h6 != null && wallets.h24 ? wallets.h6 / wallets.h24 : null,
  };
}

/** The 6h hourly volume rate is at most `limit` (default `declineRate`) of the 24h rate. */
export function volumeDecay(metrics: Metrics, limit: number = m.declineRate) {
  const { rate6, rate24 } = rates(metrics);
  return !!rate24 && rate6 != null && rate6 <= limit * rate24;
}

/** Fired signals ordered by how far each value sits above its threshold. */
export const strongestHits = (signals: Signal[]) => signals.filter((signal) => signal.hit && signal.value != null)
  .sort((a, b) => b.value! / b.threshold - a.value! / a.threshold);

/** The signal with a value closest to (or furthest past) its threshold. */
export const nearest = (signals: Signal[]) => signals.filter((signal) => signal.value != null && signal.threshold > 0)
  .sort((a, b) => b.value! / b.threshold - a.value! / a.threshold)[0] ?? null;

export interface StateInput {
  code: StateCode;
  metrics: Metrics;
  score: number;
  signals: Signal[];
  previousState?: State | null;
  reserveChange?: number | null;
  /** 6h against 24h volume rate change in the token's previous observation. */
  previousRateChange?: number | null;
}

function stateSlots({ metrics, score, signals, previousState, reserveChange, previousRateChange }: StateInput, short: boolean): Slots {
  const r = rates(metrics);
  const hits = strongestHits(signals);
  const evidence = (short ? hits.slice(0, 2) : hits).map((signal) => signal.evidence.charAt(0).toLowerCase() + signal.evidence.slice(1));
  return {
    ...constants,
    score: slot.count(score),
    trades_24h: slot.count(metrics.trades.h24),
    wallets_24h: slot.count(metrics.wallets.h24),
    reserve_usd: slot.usd(metrics.reserveUsd),
    evidence: slot.text(evidence.join(short ? ', ' : '; ')),
    rate_ratio: slot.x(r.rateRatio),
    rate_change: slot.change(r.rateChange),
    wallet_share: slot.pct(r.walletShare),
    previous_state: slot.text(previousState ?? null),
    reserve_drop: slot.pct(reserveChange == null ? null : Math.abs(reserveChange)),
    reserve_change: slot.change(reserveChange ?? null),
    previous_rate_change: slot.change(previousRateChange ?? null),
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
