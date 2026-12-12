import { methodology } from '../shared/methodology.ts';
import type { Autopsy } from '../shared/types.ts';
import { constants } from './copy/narratives.ts';
import { say, slot, type Slots } from './copy/render.ts';

/** Holder inputs for Exit Capacity, as read from CoinGecko. Stored with validation cases so the estimate can be replayed. */
export interface HolderInput {
  /** `tokens/{mint}/top_holders` rows (Analyst key), or null when the call was not made or failed. */
  top: { value: number | null; percentage: number | null; label: string | null }[] | null;
  /** `holders.distribution_percentage.top_10` from token info, in percent. */
  top10Percent: number | null;
  marketCapUsd: number | null;
  fdvUsd: number | null;
}

/** Exit Capacity: the largest holder position against the main pool reserve. See docs/METHODOLOGY.md#exit-capacity. */
export function exitEstimate(input: HolderInput, reserve: number | null, seed: string): Autopsy['exit'] {
  const cap = input.marketCapUsd ?? input.fdvUsd;
  let holderValue: number | null = null;
  let holderBasis = say('EXIT_BASIS_NONE', 'exit_basis', {}, seed)!;
  const top = input.top ?? [];
  // Liquidity accounts hold the reserve itself, so they are not holder positions.
  const largest = top.find((holder) => !methodology.poolAccountLabel.test(holder.label ?? ''));
  if (largest) {
    holderValue = largest.value ?? (largest.percentage != null && cap ? largest.percentage / 100 * cap : null);
    holderBasis = say('EXIT_BASIS_TOP', 'exit_basis', { supply_share: slot.pct(largest.percentage == null ? null : largest.percentage / 100) }, seed) ?? holderBasis;
  }
  if (holderValue == null && input.top10Percent != null && cap) {
    holderValue = (input.top10Percent / 100) * cap / 10;
    holderBasis = say('EXIT_BASIS_TOP10', 'exit_basis', { supply_share: slot.pct(input.top10Percent / 100) }, seed) ?? holderBasis;
  }
  const ratio = holderValue != null && reserve ? holderValue / reserve : null;
  const level = ratio == null ? 'Unknown' : ratio <= methodology.exit.high ? 'High' : ratio <= methodology.exit.medium ? 'Medium' : 'Low';
  const slots: Slots = { ...constants, share: slot.pct(ratio), basis: slot.text(holderBasis), holder_usd: slot.usd(holderValue), reserve_usd: slot.usd(reserve) };
  const code = `EXIT_${level.toUpperCase()}`;
  return {
    level, reserveUsd: reserve, holderValueUsd: holderValue, holderBasis, shareOfReserve: ratio,
    buffer2x: holderValue != null ? holderValue * 2 : null,
    headline: say(code, 'exit_headline', slots, seed) ?? '',
    text: say(code, 'autopsy_exit', slots, seed) ?? say('EXIT_UNKNOWN', 'autopsy_exit', slots, seed) ?? '',
  };
}
