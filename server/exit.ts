import { methodology } from '../shared/methodology.ts';
import type { Autopsy, ExitLevel } from '../shared/types.ts';
import { constants } from './copy/narratives.ts';
import { say, slot, type Slots } from './copy/render.ts';

/** Exit Capacity level of a position given as a share of the main pool reserve. The only place the limits are applied. */
export const exitLevel = (share: number | null): ExitLevel =>
  share == null || !Number.isFinite(share) || share < 0 ? 'Unknown' : share <= methodology.exit.high ? 'High' : share <= methodology.exit.medium ? 'Medium' : 'Low';

/** The reference position (`positionProbeUsd`) against a main pool reserve: the Exit Capacity every screen shows without holder data. */
export function probeExit(reserve: number | null) {
  const share = reserve != null && reserve > 0 ? methodology.positionProbeUsd / reserve : null;
  return { usd: methodology.positionProbeUsd, share, level: exitLevel(share) };
}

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
  const level = exitLevel(ratio);
  const slots: Slots = { ...constants, share: slot.pct(ratio), basis: slot.text(holderBasis), holder_usd: slot.usd(holderValue), reserve_usd: slot.usd(reserve) };
  const code = `EXIT_${level.toUpperCase()}`;
  return {
    level, reserveUsd: reserve, holderValueUsd: holderValue, holderBasis, shareOfReserve: ratio,
    positionBands: reserve != null && Number.isFinite(reserve) && reserve > 0
      ? { highUsd: reserve * methodology.exit.high, mediumUsd: reserve * methodology.exit.medium }
      : null,
    buffer2x: holderValue != null ? holderValue * 2 : null,
    headline: say(code, 'exit_headline', slots, seed) ?? '',
    text: say(code, 'autopsy_exit', slots, seed) ?? say('EXIT_UNKNOWN', 'autopsy_exit', slots, seed) ?? '',
  };
}
