import type { AutopsySources } from './types.ts';

/**
 * Which source a piece of Token Autopsy evidence comes from, decided once for the screen, the cards and the tests.
 * docs/METHODOLOGY.md#two-sources-on-one-page.
 *
 * - `state`, `reserve`: stored with the snapshot; they decide the state, so they are always "At snapshot".
 * - `rule`: the reason recorded with the move, so "At snapshot" of the move's own snapshot, not of the snapshot viewed.
 * - `trades`, `pools`: CoinGecko reads. On the newest snapshot they are read on open; on a stored snapshot they exist
 *   only when the first read after the move was kept with it, and then carry that read's time. Otherwise none.
 * - `holders`: read on open for the newest snapshot only. Holders are never kept with a move, so a stored snapshot
 *   shows no holder source even when its trades were kept.
 * - `liquidity`: CoinGecko liquidity events when they were read, else reserve changes between stored snapshots.
 */
export type EvidenceKind = 'state' | 'reserve' | 'rule' | 'trades' | 'pools' | 'holders' | 'liquidity';
export interface EvidenceSource { kind: 'snapshot' | 'live' | 'kept'; at: string | null }

export function evidenceSource(sources: Pick<AutopsySources, 'snapshotAt' | 'readAt' | 'archived' | 'kept'> & { liquidity?: 'coingecko' | 'snapshots' },
  kind: EvidenceKind, moveAt?: string | null): EvidenceSource | null {
  const snapshot: EvidenceSource = { kind: 'snapshot', at: sources.snapshotAt };
  switch (kind) {
    case 'state':
    case 'reserve':
      return snapshot;
    case 'rule':
      return moveAt ? { kind: 'snapshot', at: moveAt } : snapshot;
    case 'trades':
    case 'pools':
      if (sources.kept) return { kind: 'kept', at: sources.readAt };
      return sources.archived ? null : { kind: 'live', at: sources.readAt };
    case 'holders':
      return sources.archived ? null : { kind: 'live', at: sources.readAt };
    case 'liquidity':
      return sources.liquidity === 'coingecko' && !sources.archived ? { kind: 'live', at: sources.readAt } : snapshot;
  }
}
