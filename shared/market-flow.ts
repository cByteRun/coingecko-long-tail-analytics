import type { LiquidityMap } from './types.ts';

/** The paired reserve changes shown in the Market Pulse venue chart and its card. */
export function venueReserveMoves(byDex: LiquidityMap['byDex']) {
  const ranked = byDex.filter((venue) => venue.before > 0)
    .map((venue) => ({ ...venue, delta: venue.now - venue.before }))
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  const gain = ranked.find((row) => row.delta > 0);
  const loss = ranked.find((row) => row.delta < 0);
  const extremes = [gain, loss].filter((row) => row != null);
  return { extremes, shown: [...extremes, ...ranked.filter((row) => !extremes.includes(row))].slice(0, 5) };
}
