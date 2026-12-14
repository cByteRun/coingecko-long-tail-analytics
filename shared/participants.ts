import type { Metrics } from './types.ts';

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
