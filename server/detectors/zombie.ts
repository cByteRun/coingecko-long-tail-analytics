import { methodology as m } from '../../shared/methodology.ts';
import type { Metrics, Signal, Trade } from '../../shared/types.ts';

const pct = (value: number) => `${Math.round(value * 100)}%`;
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

/** Zombie Detector: five signals of activity that a narrow circle of wallets keeps alive. */
export function zombieSignals(metrics: Metrics, trades?: Trade[]): Signal[] {
  const { volume, trades: count, wallets, reserveUsd, buyers24h, sellers24h } = metrics;
  const perWallet = ratio(count.h24, wallets.h24);
  const overlap = wallets.h24 && buyers24h != null && sellers24h != null
    ? Math.max(0, buyers24h + sellers24h - wallets.h24) / wallets.h24 : null;
  const turnover = ratio(volume.h24, reserveUsd);
  const walletShare = ratio(wallets.h6, wallets.h24);
  const volumeShare = ratio(volume.h6, volume.h24);
  const expansionApplies = walletShare != null && volumeShare != null && (wallets.h24 ?? 0) >= 5;
  const concentration = trades?.length ? walletConcentration(trades).top5Share : null;

  return [
    {
      key: 'repetition', label: 'Repeating trades', value: perWallet, threshold: m.signals.repetition,
      hit: perWallet != null && perWallet >= m.signals.repetition,
      evidence: perWallet == null ? 'No trade counts in the snapshot' : `${perWallet.toFixed(1)} trades per wallet in 24h`,
    },
    {
      key: 'cycling', label: 'Same wallets buy and sell', value: overlap, threshold: m.signals.cycling,
      hit: overlap != null && overlap >= m.signals.cycling,
      evidence: overlap == null ? 'No buyer and seller counts' : `${pct(overlap)} of wallets both bought and sold`,
    },
    {
      key: 'concentration', label: 'Top-5 wallets dominate volume', value: concentration, threshold: m.signals.concentration,
      hit: concentration != null && concentration >= m.signals.concentration,
      evidence: concentration == null ? 'Checked on the trade sample in Token Autopsy' : `Top-5 wallets = ${pct(concentration)} of sampled volume`,
    },
    {
      key: 'turnover', label: 'Turnover far above liquidity', value: turnover, threshold: m.signals.turnover,
      hit: turnover != null && turnover >= m.signals.turnover,
      evidence: turnover == null ? 'No reserve in the snapshot' : `24h volume = ${turnover.toFixed(1)}× the pool reserve`,
    },
    {
      key: 'noExpansion', label: 'No new participants', value: expansionApplies ? walletShare : null, threshold: m.signals.noExpansion,
      hit: expansionApplies && walletShare! >= m.signals.noExpansion && volumeShare! >= 0.25,
      evidence: expansionApplies ? `${pct(walletShare!)} of 24h wallets also traded in the last 6h` : 'Too few wallets to compare',
    },
  ];
}

export const scoreOf = (signals: Signal[]) => signals.filter((signal) => signal.hit).length;
