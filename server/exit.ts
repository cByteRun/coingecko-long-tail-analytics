import { methodology } from '../shared/methodology.ts';
import type { Autopsy, ExitLevel } from '../shared/types.ts';
import { constants } from './copy/narratives.ts';
import { join, say, slot, type Slots } from './copy/render.ts';

/** Exit Capacity level of a position given as a share of the main pool reserve. The only place the limits are applied. */
export const exitLevel = (share: number | null): ExitLevel =>
  share == null || !Number.isFinite(share) || share < 0 ? 'Unknown' : share <= methodology.exit.high ? 'High' : share <= methodology.exit.medium ? 'Medium' : 'Low';

/** The reference position (`positionProbeUsd`) against a main pool reserve: the Exit Capacity every screen shows without holder data. */
export function probeExit(reserve: number | null) {
  const share = reserve != null && Number.isFinite(reserve) && reserve > 0 ? methodology.positionProbeUsd / reserve : null;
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
  const probe = probeExit(reserve);
  const ratio = holderValue != null && reserve != null && probe.share != null ? holderValue / reserve : null;
  const level = exitLevel(ratio);
  const slots: Slots = { ...constants, share: slot.pct(ratio), holder_usd: slot.usd(holderValue), reserve_usd: slot.usd(reserve),
    probe_level: slot.text(probe.level), holder_level: slot.text(level) };
  const code = `EXIT_${level.toUpperCase()}`;
  const comparison = level === probe.level ? 'EXIT_COMPARE_SAME'
    : holderValue != null && holderValue > probe.usd ? (probe.level === 'High' ? 'EXIT_COMPARE_TIGHTER_HIGH' : 'EXIT_COMPARE_TIGHTER')
    : 'EXIT_COMPARE_LOOSER';
  const text = probe.level === 'Unknown' ? say('EXIT_UNKNOWN', 'autopsy_exit', slots, seed)
    : level === 'Unknown' ? say('EXIT_COMPARE_REFERENCE_ONLY', 'autopsy_exit', slots, seed)
    : join([say(comparison, 'exit_comparison', slots, seed), say('EXIT_COMPARE_VALUES', 'autopsy_exit', slots, seed)]);
  return {
    level, reserveUsd: reserve, holderValueUsd: holderValue, holderBasis, shareOfReserve: ratio,
    positionBands: reserve != null && Number.isFinite(reserve) && reserve > 0
      ? { highUsd: reserve * methodology.exit.high, mediumUsd: reserve * methodology.exit.medium }
      : null,
    buffer2x: holderValue != null ? holderValue * 2 : null,
    headline: say(code, 'exit_headline', slots, seed) ?? '',
    text: text ?? '',
  };
}

const levelRank: Record<ExitLevel, number> = { High: 3, Medium: 2, Low: 1, Unknown: 0 };

/**
 * Exit Capacity over time: the same position (holder estimate, else the reference position) against an earlier main pool
 * reserve and the current one. Null when either reserve is missing or the earlier observation is the current one.
 */
export function exitTrend(holderValueUsd: number | null, before: { at: string; reserveUsd: number | null } | null,
  reserveNow: number | null, seed: string): Autopsy['exit']['trend'] {
  if (!before || before.reserveUsd == null || before.reserveUsd <= 0 || reserveNow == null || reserveNow <= 0) return null;
  const basis = holderValueUsd != null && holderValueUsd > 0 ? 'holder' as const : 'reference' as const;
  const positionUsd = basis === 'holder' ? holderValueUsd! : methodology.positionProbeUsd;
  const side = (reserveUsd: number) => ({ reserveUsd, share: positionUsd / reserveUsd, level: exitLevel(positionUsd / reserveUsd) });
  const then = side(before.reserveUsd);
  const now = side(reserveNow);
  const code = levelRank[now.level] < levelRank[then.level] ? 'EXIT_TREND_NARROWED'
    : levelRank[now.level] > levelRank[then.level] ? 'EXIT_TREND_WIDENED'
    // A reserve move smaller than `liquidityEvent` is price noise: the text says the reserve held.
    : Math.abs(now.reserveUsd / then.reserveUsd - 1) < methodology.liquidityEvent ? 'EXIT_TREND_FLAT' : 'EXIT_TREND_SAME';
  const text = say(code, 'exit_trend', {
    then: slot.time(before.at), reserve_before: slot.usd(then.reserveUsd), reserve_usd: slot.usd(now.reserveUsd),
    position_usd: slot.usd(positionUsd), share_before: slot.pct(then.share), level_before: slot.text(then.level),
    share: slot.pct(now.share), level: slot.text(now.level),
  }, seed);
  return text ? { at: before.at, basis, positionUsd, before: then, now, text } : null;
}
