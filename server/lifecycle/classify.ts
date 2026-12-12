import { methodology as m } from '../../shared/methodology.ts';
import type { Metrics, Signal, State, StateCode } from '../../shared/types.ts';
import { rates, stateReason } from '../copy/narratives.ts';
import { scoreOf, zombieSignals } from '../detectors/zombie.ts';

export interface Classification {
  state: State;
  code: StateCode;
  score: number;
  signals: Signal[];
  why: string;
}

const hours = (from: string | null, now: number) => (from ? (now - Date.parse(from)) / 3600000 : null);

/**
 * State rules v0 in priority order, see docs/METHODOLOGY.md#lifecycle-states.
 * `seed` (mint and snapshot time) fixes the wording variant of the reason.
 */
export function classify(metrics: Metrics, previous: { state: State; reserveUsd: number | null } | null,
  poolCreatedAt: string | null, now = Date.now(), seed = ''): Classification {
  const signals = zombieSignals(metrics);
  const score = scoreOf(signals);
  const { reserveUsd, trades } = metrics;
  const reserveChange = previous?.reserveUsd && reserveUsd != null ? reserveUsd / previous.reserveUsd - 1 : null;
  const result = (state: State, code: StateCode): Classification => ({
    state, code, score, signals,
    why: stateReason({ code, metrics, score, signals, previousState: previous?.state ?? null, reserveChange }, seed),
  });

  if (reserveUsd == null || trades.h24 == null) return result('Unknown', 'STATE_UNKNOWN_NO_DATA');
  if (trades.h24 === 0) return result('Dormant', 'STATE_DORMANT');
  if (trades.h24 < m.minTrades24h) return result('Unknown', 'STATE_UNKNOWN_FEW_TRADES');
  if (score >= m.zombieScore) return result('Zombie', 'STATE_ZOMBIE');

  const age = hours(poolCreatedAt, now) ?? 0;
  const { rate6, rate24, rateEarlier, walletShare } = rates(metrics);
  const wasWeak = previous ? previous.state === 'Dormant' || previous.state === 'Declining' : age >= m.revivalAgeHours;
  if (wasWeak && rateEarlier && rate6 != null && rate6 >= m.revivalRate * rateEarlier
    && (walletShare ?? 0) >= m.revivalWallets && age >= m.revivalAgeHours) {
    return result('Reviving', 'STATE_REVIVING');
  }
  if (reserveChange != null && reserveChange <= -m.reserveDrop) return result('Declining', 'STATE_DECLINING_RESERVE');
  if (age >= m.declineAgeHours && rate24 && rate6 != null && rate6 <= m.declineRate * rate24) return result('Declining', 'STATE_DECLINING_VOLUME');
  return result('Alive', 'STATE_ALIVE');
}
