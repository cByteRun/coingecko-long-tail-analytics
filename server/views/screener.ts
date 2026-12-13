import type { ScreenerResponse } from '../../shared/types.ts';
import { latestSnapshot, meta, rowsOf, screenerTransitionCounts, snapshotHistory, snapshotNear } from '../store.ts';
import { ageDays, day } from './common.ts';

export async function screener(snapshotId?: number): Promise<ScreenerResponse> {
  const snapshot = snapshotId === undefined ? await latestSnapshot() : (await snapshotHistory(snapshotId))[0];
  if (!snapshot) {
    return { meta: await meta(null), tokens: [], context: { volume24h: 0, volumeChange: null, newTokens48h: 0, zombieToReviving48h: 0, transitions48h: 0 } };
  }
  const now = snapshot.asOf.getTime();
  const [info, tokens, earlier, moves] = await Promise.all([
    meta(snapshot),
    rowsOf(snapshot.id, snapshot.asOf),
    snapshotNear(new Date(now - day), snapshot.asOf, 6 * 3600000),
    screenerTransitionCounts(new Date(now - 2 * day), snapshot.asOf),
  ]);
  const volume24h = tokens.reduce((sum, row) => sum + (row.metrics.volume.h24 ?? 0), 0);
  let volumeChange: number | null = null;
  if (earlier) {
    const previous = new Map((await rowsOf(earlier.id)).map((row) => [row.mint, row.metrics.volume.h24 ?? 0]));
    const shared = tokens.filter((row) => previous.has(row.mint));
    const before = shared.reduce((sum, row) => sum + previous.get(row.mint)!, 0);
    const after = shared.reduce((sum, row) => sum + (row.metrics.volume.h24 ?? 0), 0);
    volumeChange = before > 0 ? after / before - 1 : null;
  }
  return {
    meta: info,
    tokens,
    context: {
      volume24h,
      volumeChange,
      newTokens48h: tokens.filter((row) => (ageDays(row, now) ?? Infinity) <= 2).length,
      zombieToReviving48h: moves.reviving,
      transitions48h: moves.classified,
    },
  };
}
