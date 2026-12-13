import type { LifecycleRead, ScreenerResponse } from '../../shared/types.ts';
import { referencePosition, tokenRead } from '../copy/read.ts';
import { tokenLens, watchable } from '../copy/watch.ts';
import { latestSnapshot, lifecycleMoves, meta, recentTransitions, rowsOf, screenerTransitionCounts, snapshotHistory, snapshotNear } from '../store.ts';
import { ageDays, day } from './common.ts';

/** Token read for the Token Screener preview, from one snapshot row and its last move. */
export async function rowRead(mint: string, snapshotId?: number): Promise<{ read: LifecycleRead } | null> {
  const snapshot = snapshotId === undefined ? await latestSnapshot() : (await snapshotHistory(snapshotId))[0];
  if (!snapshot) return null;
  const token = (await rowsOf(snapshot.id, snapshot.asOf)).find((row) => row.mint === mint);
  if (!token) return null;
  const [lastMove] = await recentTransitions(1, undefined, mint, snapshot.asOf);
  return { read: tokenRead({ token, lastMove: lastMove ?? null, asOf: snapshot.asOf.toISOString() }) };
}

export async function screener(snapshotId?: number, movedSince?: Date): Promise<ScreenerResponse> {
  const snapshot = snapshotId === undefined ? await latestSnapshot() : (await snapshotHistory(snapshotId))[0];
  if (!snapshot) {
    return { meta: await meta(null), tokens: [], context: { volume24h: 0, volumeChange: null, newTokens48h: 0, zombieToReviving48h: 0, transitions48h: 0 } };
  }
  const now = snapshot.asOf.getTime();
  const [info, tokens, earlier, moves, briefMoves] = await Promise.all([
    meta(snapshot),
    rowsOf(snapshot.id, snapshot.asOf),
    snapshotNear(new Date(now - day), snapshot.asOf, 6 * 3600000),
    screenerTransitionCounts(new Date(now - 2 * day), snapshot.asOf),
    movedSince ? lifecycleMoves(movedSince, snapshot.asOf) : [],
  ]);
  const briefByMint = new Map(briefMoves.map(({ mint, ...move }) => [mint, move]));
  const trending = tokens.filter((row) => row.trendingRank != null);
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
    snapshotId: snapshot.id,
    // Same rule as the read: a reference position against each main pool reserve.
    // Trending tokens on the watchlist carry the same lens as a Daily Research row, ranked against this snapshot's trending set.
    tokens: tokens.map(({ transitionTo, ...row }) => {
      const asOf = snapshot.asOf.toISOString();
      const { share, level, impact } = referencePosition(row.metrics.reserveUsd, `${row.mint}|${asOf}|read`);
      const lastMove = row.previousState && transitionTo && row.changedAt
        ? { from: row.previousState, to: transitionTo, at: row.changedAt } : null;
      const lens = row.trendingRank != null && watchable(row) ? tokenLens(row, trending, snapshot.asOf) : undefined;
      return { ...row, probe: { share, level, impact }, read: tokenRead({ token: row, lastMove, asOf }), briefMove: briefByMint.get(row.mint), ...(lens ? { lens } : {}) };
    }),
    context: {
      volume24h,
      volumeChange,
      newTokens48h: tokens.filter((row) => (ageDays(row, now) ?? Infinity) <= 2).length,
      zombieToReviving48h: moves.reviving,
      transitions48h: moves.classified,
    },
  };
}
