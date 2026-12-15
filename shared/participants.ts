import { aliveStates, methodology } from './methodology.ts';
import type { Metrics, State } from './types.ts';

/** Map coordinate for a wallet's net side. Spread the two edges so one-sided trades remain visible. */
export function walletMapSide(net: number, wallet: string) {
  let hash = 0;
  for (const char of wallet) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  const spread = ((Math.abs(hash) % 1000) / 1000 - 0.5) * 0.08;
  return Math.max(-1.05, Math.min(1.05, net + (Math.abs(net) > 0.98 ? spread : 0)));
}

/**
 * Main-pool wallets of the last 24h split by side, from CoinGecko wallet, buyer and seller counts,
 * docs/METHODOLOGY.md#participant-breakdown. A wallet that both bought and sold is counted once in `wallets` and once in
 * each of `buyers` and `sellers`, so both = buyers + sellers − wallets. The "Same wallets buy and sell" signal reads `both`.
 * Null when a count is missing or there are no wallets. Describes observed trading; it names no role.
 */
export function walletSides(metrics: Pick<Metrics, 'wallets' | 'buyers24h' | 'sellers24h'>) {
  const wallets = metrics.wallets.h24;
  const { buyers24h: buyers, sellers24h: sellers } = metrics;
  if (!wallets || buyers == null || sellers == null) return null;
  const both = Math.min(wallets, Math.max(0, buyers + sellers - wallets));
  const buyOnly = Math.max(0, buyers - both);
  const sellOnly = Math.max(0, sellers - both);
  // Shares of the 24h wallet count, so `both` equals the signal value. They sum to 1 when the counts are consistent.
  return { wallets, buyOnly: buyOnly / wallets, both: both / wallets, sellOnly: sellOnly / wallets, counts: { buyOnly, both, sellOnly } };
}

/**
 * Accumulation pattern, docs/METHODOLOGY.md#accumulation-pattern: an active token whose 24h wallets mostly bought and did
 * not sell, by the `accumulation` parameters. Counts sides of observed trading; it does not size wallets or name intent.
 */
export function isAccumulation(row: { state: State; metrics: Pick<Metrics, 'wallets' | 'buyers24h' | 'sellers24h'> }) {
  const { buyOnly, ratio, wallets } = methodology.accumulation;
  const sides = walletSides(row.metrics);
  if (!sides || !aliveStates.has(row.state) || sides.wallets < wallets) return false;
  return sides.buyOnly >= buyOnly && sides.counts.buyOnly >= ratio * Math.max(1, sides.counts.sellOnly);
}
