import { methodology as m } from '../shared/methodology.ts';
import { cgUncached, num, sourceMode } from './coingecko.ts';

/** Credits of the CoinGecko account in its calendar month: used by every product on the key, planned by now, included. */
export interface Quota { used: number; planned: number; included: number }

/** The plan spreads `quota.collectShare` of the monthly credits evenly from the first day of the UTC month to the last. */
export function plannedCredits(included: number, at: Date): number {
  const start = Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), 1);
  const end = Date.UTC(at.getUTCFullYear(), at.getUTCMonth() + 1, 1);
  return Math.floor(included * m.quota.collectShare * ((at.getTime() - start) / (end - start)));
}

/**
 * The quota when the account is ahead of the plan, so the snapshot has to wait; null when it may be taken.
 * Checked before every snapshot, docs/ARCHITECTURE.md#coingecko-client. When CoinGecko does not report the credits the
 * snapshot is taken: a change in `/key` must not stop the history.
 */
export async function quotaHold(at = new Date()): Promise<Quota | null> {
  if (sourceMode() !== 'pro') return null;
  const key = await cgUncached('/key').catch(() => null);
  // CoinGecko refused the key: the snapshot is taken with the next access, which has its own ceiling.
  if (sourceMode() !== 'pro') return null;
  const used = num(key?.current_total_monthly_calls);
  const included = num(key?.monthly_call_credit);
  if (used == null || !included) {
    console.warn('CoinGecko did not report the monthly credits. The snapshot is taken without the quota check.');
    return null;
  }
  const planned = plannedCredits(included, at);
  return used > planned ? { used, planned, included } : null;
}

export const holdText = ({ used, planned, included }: Quota) =>
  `Snapshot skipped: ${used} of ${included} monthly CoinGecko credits are used, the plan allows ${planned} by now.`;
