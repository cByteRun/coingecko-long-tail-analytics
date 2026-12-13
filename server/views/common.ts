import { aliveStates } from '../../shared/methodology.ts';
import type { SegmentRate, State, TokenRow } from '../../shared/types.ts';

export const day = 86400000;
export const ageDays = (row: TokenRow, now: number) => (row.poolCreatedAt ? (now - Date.parse(row.poolCreatedAt)) / day : null);
export const isAlive = (state: State) => aliveStates.has(state);
export const share = (part: number, total: number) => (total > 0 ? part / total : null);

export function segmentRates(rows: TokenRow[], key: (row: TokenRow) => string, minTokens = 1): SegmentRate[] {
  const groups = new Map<string, TokenRow[]>();
  for (const row of rows) groups.set(key(row), [...(groups.get(key(row)) ?? []), row]);
  return [...groups].filter(([, list]) => list.length >= minTokens).map(([name, list]) => {
    const known = list.filter((row) => row.state !== 'Unknown');
    return {
      name, tokens: list.length, classified: known.length,
      aliveRate: share(known.filter((row) => isAlive(row.state)).length, known.length),
      zombieRate: share(known.filter((row) => row.state === 'Zombie').length, known.length),
      dormantRate: share(known.filter((row) => row.state === 'Dormant').length, known.length),
    };
  }).sort((a, b) => b.tokens - a.tokens);
}

/** Tokens sampled at launch: everything except tokens we only know from the trending list. */
export const launchCohort = (rows: TokenRow[]) => rows.filter((row) => row.sources.some((source) => source !== 'trending'));

export function compareLabel(from: Date, to: Date) {
  const hours = (to.getTime() - from.getTime()) / 3600000;
  if (hours < 1) return `vs. ${Math.max(1, Math.round(hours * 60))}m`;
  return hours >= 36 ? `vs. ${Math.round(hours / 24)}D` : `vs. ${Math.max(1, Math.round(hours))}h`;
}
