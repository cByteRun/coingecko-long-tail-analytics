import { methodology as m } from '../../shared/methodology.ts';
import type { Metrics, Signal, State } from '../../shared/types.ts';
import { scoreOf, zombieSignals } from '../detectors/zombie.ts';

export interface Classification {
  state: State;
  score: number;
  signals: Signal[];
  why: string;
}

const pct = (value: number) => `${value > 0 ? '+' : ''}${Math.round(value * 100)}%`;
const hours = (from: string | null, now: number) => (from ? (now - Date.parse(from)) / 3600000 : null);

/** State rules v0 in priority order, see docs/CONCEPT.md. */
export function classify(metrics: Metrics, previous: { state: State; reserveUsd: number | null } | null,
  poolCreatedAt: string | null, now = Date.now()): Classification {
  const signals = zombieSignals(metrics);
  const score = scoreOf(signals);
  const { reserveUsd, volume, trades, wallets } = metrics;
  const result = (state: State, why: string) => ({ state, score, signals, why });

  if (reserveUsd == null || trades.h24 == null) return result('Unknown', 'CoinGecko returned no reserve or trade counts for the pool.');
  if (trades.h24 === 0) return result('Dormant', 'No trades in the last 24 hours.');
  if (trades.h24 < m.minTrades24h) return result('Unknown', `Only ${trades.h24} trades in 24h, below the ${m.minTrades24h}-trade minimum.`);

  const hits = signals.filter((signal) => signal.hit);
  if (score >= m.zombieScore) {
    return result('Zombie', `${score} of 5 signals: ${hits.map((signal) => signal.evidence.toLowerCase()).join('; ')}. Manipulation not proven.`);
  }

  const age = hours(poolCreatedAt, now);
  const rate6 = (volume.h6 ?? 0) / 6;
  const rate24 = (volume.h24 ?? 0) / 24;
  const rateEarlier = Math.max(0, (volume.h24 ?? 0) - (volume.h6 ?? 0)) / 18;
  const walletsRecent = wallets.h6 != null && wallets.h24 ? wallets.h6 / wallets.h24 : 0;
  const wasWeak = previous ? previous.state === 'Dormant' || previous.state === 'Declining' : (age ?? 0) >= 24;
  if (wasWeak && rateEarlier > 0 && rate6 >= m.revivalRate * rateEarlier && walletsRecent >= 0.4 && (age ?? 0) >= 24) {
    return result('Reviving', `Volume rate of the last 6h is ${(rate6 / rateEarlier).toFixed(1)}× the earlier 18h and ${Math.round(walletsRecent * 100)}% of wallets are recent${previous ? `, after ${previous.state}` : ''}.`);
  }

  const reserveChange = previous?.reserveUsd ? reserveUsd / previous.reserveUsd - 1 : null;
  if (reserveChange != null && reserveChange <= -m.reserveDrop) return result('Declining', `Reserve fell ${pct(reserveChange)} since the previous snapshot.`);
  if ((age ?? 0) >= 12 && rate24 > 0 && rate6 <= m.declineRate * rate24) {
    return result('Declining', `Hourly volume of the last 6h is ${pct(rate6 / rate24 - 1)} vs the 24h average.`);
  }
  return result('Alive', `${trades.h24.toLocaleString('en-US')} trades from ${(wallets.h24 ?? 0).toLocaleString('en-US')} wallets in 24h, ${score} of 5 zombie signals.`);
}
