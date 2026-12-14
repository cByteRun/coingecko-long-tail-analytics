import { methodology as m } from '../../shared/methodology.ts';
import type { Metrics, Signal, Trade } from '../../shared/types.ts';
import { constants } from '../copy/narratives.ts';
import { say, slot } from '../copy/render.ts';

/** Evidence line for a signal, or the coverage gap that leaves it unscored. */
const line = (code: string, slots: Parameters<typeof say>[2]) => say(code, 'signal', { ...constants, ...slots }, '') ?? '';
const ratio = (a: number | null, b: number | null) => (a == null || b == null || b <= 0 ? null : a / b);

/** Top-5 wallets by USD volume in a trade sample. */
export function walletConcentration(trades: Trade[]) {
  const byWallet = new Map<string, { volume: number; trades: number }>();
  for (const trade of trades) {
    const row = byWallet.get(trade.wallet) ?? { volume: 0, trades: 0 };
    row.volume += trade.usd;
    row.trades += 1;
    byWallet.set(trade.wallet, row);
  }
  const total = trades.reduce((sum, trade) => sum + trade.usd, 0);
  const top = [...byWallet].map(([wallet, row]) => ({ wallet, ...row, share: total > 0 ? row.volume / total : 0 }))
    .sort((a, b) => b.volume - a.volume);
  const top5Volume = top.slice(0, 5).reduce((sum, row) => sum + row.volume, 0);
  return { top, top5Volume, top5Share: total > 0 ? top5Volume / total : null };
}

/** Hours since the pool opened, or null when CoinGecko gives no creation time. */
export const poolAge = (poolCreatedAt: string | null | undefined, now: number) => {
  const created = poolCreatedAt ? Date.parse(poolCreatedAt) : NaN;
  return Number.isFinite(created) ? (now - created) / 3600000 : null;
};

/**
 * Zombie Detector: five signals of activity that a narrow circle of wallets keeps alive.
 * `ageHours` is the pool age at the snapshot; No new participants needs a full 24h window.
 */
export function zombieSignals(metrics: Metrics, trades?: Trade[], ageHours?: number | null): Signal[] {
  const { volume, trades: count, wallets, reserveUsd, buyers24h, sellers24h } = metrics;
  const perWallet = ratio(count.h24, wallets.h24);
  const overlap = wallets.h24 && buyers24h != null && sellers24h != null
    ? Math.max(0, buyers24h + sellers24h - wallets.h24) / wallets.h24 : null; // the same count as walletSides().both
  const turnover = ratio(volume.h24, reserveUsd);
  const walletShare = ratio(wallets.h6, wallets.h24);
  const volumeShare = ratio(volume.h6, volume.h24);
  // An unknown age stays unknown: the signal needs a full day of pool age, so without a creation time it stays empty.
  const young = ageHours != null && ageHours < m.expansionAgeHours;
  const expansionApplies = ageHours != null && !young && walletShare != null && volumeShare != null && (wallets.h24 ?? 0) >= m.expansionWallets;
  const concentration = trades?.length ? walletConcentration(trades).top5Share : null;

  return [
    {
      key: 'repetition', label: 'Repeating trades', value: perWallet, threshold: m.signals.repetition,
      hit: perWallet != null && perWallet >= m.signals.repetition,
      evidence: perWallet == null ? line('COV_NO_TRADE_COUNTS', {}) : line('SIG_REPETITION', { per_wallet: slot.num(perWallet) }),
    },
    {
      key: 'cycling', label: 'Same wallets buy and sell', value: overlap, threshold: m.signals.cycling,
      hit: overlap != null && overlap >= m.signals.cycling,
      evidence: overlap == null ? line('COV_NO_BUYERS_SELLERS', {}) : line('SIG_CYCLING', { share: slot.pct(overlap) }),
    },
    {
      key: 'concentration', label: 'Top-5 wallets dominate volume', value: concentration, threshold: m.signals.concentration,
      hit: concentration != null && concentration >= m.signals.concentration,
      evidence: concentration == null ? line('COV_NEEDS_TRADE_SAMPLE', {}) : line('SIG_CONCENTRATION', { share: slot.pct(concentration) }),
    },
    {
      key: 'turnover', label: 'Turnover far above liquidity', value: turnover, threshold: m.signals.turnover,
      hit: turnover != null && turnover >= m.signals.turnover,
      evidence: turnover == null ? line('COV_NO_RESERVE', {}) : line('SIG_TURNOVER', { turnover: slot.x(turnover) }),
    },
    {
      key: 'noExpansion', label: 'No new participants', value: expansionApplies ? walletShare : null, threshold: m.signals.noExpansion,
      hit: expansionApplies && walletShare! >= m.signals.noExpansion && volumeShare! >= m.expansionVolume,
      evidence: expansionApplies ? line('SIG_NO_EXPANSION', { share: slot.pct(walletShare) }) : line(ageHours == null ? 'COV_NO_POOL_AGE' : young ? 'COV_YOUNG_POOL' : 'COV_FEW_WALLETS', {}),
    },
  ];
}

export const scoreOf = (signals: Signal[]) => signals.filter((signal) => signal.hit).length;
