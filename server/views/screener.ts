import type { ScreenerResponse } from '../../shared/types.ts';
import { latestSnapshot, meta, recentTransitions, rowsOf, snapshotNear } from '../store.ts';
import { ageDays, day } from './common.ts';

export async function screener(): Promise<ScreenerResponse> {
  const snapshot = await latestSnapshot();
  const info = await meta(snapshot);
  if (!snapshot) {
    return { meta: info, tokens: [], context: { volume24h: 0, volumeChange: null, newTokens48h: 0, zombieToReviving48h: 0, transitions48h: 0 } };
  }
  const now = snapshot.asOf.getTime();
  const tokens = await rowsOf(snapshot.id);
  const volume24h = tokens.reduce((sum, row) => sum + (row.metrics.volume.h24 ?? 0), 0);
  const earlier = await snapshotNear(new Date(now - day), snapshot.asOf, 6 * 3600000);
  let volumeChange: number | null = null;
  if (earlier) {
    const previous = new Map((await rowsOf(earlier.id)).map((row) => [row.mint, row.metrics.volume.h24 ?? 0]));
    const shared = tokens.filter((row) => previous.has(row.mint));
    const before = shared.reduce((sum, row) => sum + previous.get(row.mint)!, 0);
    const after = shared.reduce((sum, row) => sum + (row.metrics.volume.h24 ?? 0), 0);
    volumeChange = before > 0 ? after / before - 1 : null;
  }
  const moves = await recentTransitions(5000, new Date(now - 2 * day));
  return {
    meta: info,
    tokens,
    context: {
      volume24h,
      volumeChange,
      newTokens48h: tokens.filter((row) => (ageDays(row, now) ?? Infinity) <= 2).length,
      zombieToReviving48h: moves.filter((move) => move.from === 'Zombie' && move.to === 'Reviving').length,
      transitions48h: moves.length,
    },
  };
}
