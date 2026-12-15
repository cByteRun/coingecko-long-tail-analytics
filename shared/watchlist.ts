import type { TokenRow } from './types.ts';

type WatchReading = Pick<TokenRow, 'mint' | 'state' | 'probe' | 'liquidity'>;
const flaggedStates = new Set(['Zombie', 'Declining', 'Dormant']);

/** The latest observed evidence for each distinct mint saved by the reader. */
export function watchlistRead<T extends WatchReading>(saved: readonly string[], tokens: readonly T[]) {
  const mints = new Set(saved);
  const matched = new Map<string, T>();
  for (const token of tokens) {
    if (mints.has(token.mint)) matched.set(token.mint, token);
  }
  const flagged = new Set<string>();
  for (const row of matched.values()) {
    if (flaggedStates.has(row.state) || row.probe?.level === 'Low' || row.liquidity?.level === 'Outflow' || row.liquidity?.lp === 'removed') {
      flagged.add(row.mint);
    }
  }
  const rows = [...matched.values()].sort((a, b) => Number(flagged.has(b.mint)) - Number(flagged.has(a.mint)));
  return { rows, flagged, total: mints.size, missing: mints.size - rows.length };
}
