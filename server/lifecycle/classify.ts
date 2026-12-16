import { methodology as m } from '../../shared/methodology.ts';
import type { Metrics, Signal, State, StateCode } from '../../shared/types.ts';
import { rates, stateReason, volumeDecay, type RateMetrics } from '../copy/narratives.ts';
import { poolAge, scoreOf, zombieSignals } from '../detectors/zombie.ts';
import { goldenChecksOf, goldenHold } from './flow.ts';

export { goldenChecksOf } from './flow.ts';

export type PriorMetrics = RateMetrics & Pick<Metrics, 'reserveUsd'> & { golden?: Metrics['golden'] | null };

export interface Classification {
  state: State;
  code: StateCode;
  score: number;
  signals: Signal[];
  why: string;
}

const hours = (from: string | null, now: number) => (from ? (now - Date.parse(from)) / 3600000 : null);

/**
 * The reserve the drop rule compares with: the highest stored reserve of the last `reserveWindowHours`, or the previous
 * reading when it is higher (it counts even when older than the window). Margins and Questions use the same base.
 */
export const reserveBase = (reserveHigh: number | null | undefined, previousReserve: number | null | undefined) =>
  Math.max(reserveHigh ?? 0, previousReserve ?? 0) || null;

/** `reserveBase` from stored observations, oldest first, before the reading at `until`. */
export function reserveBaseOf(history: { asOf: Date; reserveUsd: number | null }[], until: Date) {
  const before = history.filter((row) => row.asOf < until);
  const from = until.getTime() - m.reserveWindowHours * 3600000;
  const high = before.filter((row) => row.asOf.getTime() >= from).reduce<number | null>((top, row) => Math.max(top ?? 0, row.reserveUsd ?? 0) || top, null);
  return reserveBase(high, before.at(-1)?.reserveUsd);
}

/**
 * State rules in priority order, see docs/METHODOLOGY.md#lifecycle-states.
 * `previous` is the token's last observation; its metrics confirm a volume decay. `reserveHigh` is the highest reserve
 * stored for the token over `reserveWindowHours` before this observation; without it the previous reserve stands in.
 * `seed` (mint and snapshot time) fixes the wording variant of the reason.
 */
export function classify(metrics: Metrics, previous: { state: State; code?: StateCode | null; reserveUsd: number | null; reserveHigh?: number | null; metrics?: PriorMetrics | null } | null,
  poolCreatedAt: string | null, now = Date.now(), seed = ''): Classification {
  const signals = zombieSignals(metrics, undefined, poolAge(poolCreatedAt, now));
  const score = scoreOf(signals);
  const { reserveUsd, trades } = metrics;
  const base = reserveBase(previous?.reserveHigh, previous?.reserveUsd);
  const reserveChange = base && reserveUsd != null ? reserveUsd / base - 1 : null;
  const previousRateChange = previous?.metrics ? rates(previous.metrics).rateChange : null;
  const result = (state: State, code: StateCode, failed?: string[]): Classification => ({
    state, code, score, signals,
    why: stateReason({ code, metrics, score, signals, previousState: previous?.state ?? null, reserveChange, previousRateChange, failed }, seed),
  });

  if (reserveUsd == null || trades.h24 == null) return result('Unknown', 'STATE_UNKNOWN_NO_DATA');
  if (trades.h24 === 0) return result('Dormant', 'STATE_DORMANT');
  if (reserveUsd < m.minLifecycleReserve) return result('Unknown', 'STATE_UNKNOWN_THIN_RESERVE');
  if (trades.h24 < m.minTrades24h) return result('Unknown', 'STATE_UNKNOWN_FEW_TRADES');
  if (score >= m.zombieScore) return result('Zombie', 'STATE_ZOMBIE');

  const age = hours(poolCreatedAt, now) ?? 0;
  const { rate6, rateEarlier, walletShare, quietEarlier } = rates(metrics);
  // Without a previous observation only an earlier 18h with no volume shows the pool was weak; a rising rate alone does not.
  const wasWeak = previous ? previous.state === 'Dormant' || previous.state === 'Declining' : quietEarlier && age >= m.revivalAgeHours;
  // Volume after an earlier 18h without any counts as a rise: a Dormant pool that trades again has all its volume in the last 6h.
  const rising = quietEarlier || (!!rateEarlier && rate6 != null && rate6 >= m.revivalRate * rateEarlier);
  if (wasWeak && rising && (walletShare ?? 0) >= m.revivalWallets && age >= m.revivalAgeHours) {
    return result('Reviving', 'STATE_REVIVING');
  }
  if (reserveChange != null && reserveChange <= -m.reserveDrop) return result('Declining', 'STATE_DECLINING_RESERVE');
  // One slow window is not a decline: the decay must also show in the previous observation, or continue a Declining state.
  const confirmed = previous?.state === 'Declining' || (!!previous?.metrics && volumeDecay(previous.metrics));
  if (age >= m.declineAgeHours && volumeDecay(metrics) && confirmed) return result('Declining', 'STATE_DECLINING_VOLUME');
  // Hysteresis: leaving Declining takes a real recovery, not a step across the entry cutoff.
  if (previous?.state === 'Declining' && age >= m.declineAgeHours && volumeDecay(metrics, m.declineHoldRate)) return result('Declining', 'STATE_DECLINING_HOLD');
  // Golden, docs/METHODOLOGY.md#golden-setup-and-confirmation: a setup is confirmed by the next snapshot, never by its own.
  const { checks } = goldenChecksOf(score, metrics);
  const wasSetup = previous?.code === 'STATE_ALIVE_GOLDEN_SETUP';
  // A Golden reading of an earlier rule has no setup to hold, so the token is read as a new candidate.
  const wasGolden = previous?.state === 'Golden' && !!previous.metrics?.golden;
  if (wasSetup || wasGolden) {
    const hold = goldenHold(metrics);
    const gate = (['signals', 'exit'] as const).filter((key) => !checks[key]);
    if (hold.ok && !gate.length) return result('Golden', 'STATE_GOLDEN');
    return result('Alive', 'STATE_ALIVE_GOLDEN_LOST', [...gate, ...hold.failed]);
  }
  const fresh = metrics.golden?.read === 'setup' && Date.parse(metrics.golden.readAt) >= now - 60000;
  if (fresh && Object.values(checks).every(Boolean)) return result('Alive', 'STATE_ALIVE_GOLDEN_SETUP');
  return result('Alive', 'STATE_ALIVE');
}
