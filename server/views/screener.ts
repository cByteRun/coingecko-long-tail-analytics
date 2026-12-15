import type { LifecycleRead, ScreenerResponse, State } from '../../shared/types.ts';
import { methodology } from '../../shared/methodology.ts';
import { durabilityLevel, inChurnWindow } from '../lifecycle/durability.ts';
import { referencePosition, tokenRead } from '../copy/read.ts';
import { goldenStage, tokenLens, watchable } from '../copy/watch.ts';
import { outcomeTable, heldSince, latestSnapshot, lifecycleMoves, meta, moveChecks, recentTransitions, rowsOf, screenerTransitionCounts, snapshotHistory, snapshotNear } from '../store.ts';
import { ageDays, day } from './common.ts';
import { confirmation } from './confirm.ts';
import { say, slot } from '../copy/render.ts';
import { flowsOf, flowWindowOk } from '../lifecycle/liquidity.ts';

/** Token read for the Token Screener preview, from one snapshot row and its last move. */
export async function rowRead(mint: string, snapshotId?: number): Promise<{ read: LifecycleRead } | null> {
  const snapshot = snapshotId === undefined ? await latestSnapshot() : (await snapshotHistory(snapshotId))[0];
  if (!snapshot) return null;
  const token = (await rowsOf(snapshot.id, snapshot.asOf)).find((row) => row.mint === mint);
  if (!token) return null;
  const [lastMove] = await recentTransitions(1, undefined, mint, snapshot.asOf);
  return { read: tokenRead({ token, lastMove: lastMove ?? null, asOf: snapshot.asOf.toISOString() }) };
}

/**
 * `then` adds each row's state at that earlier snapshot for tokens in the given Market Pulse view then, so a State
 * Transition Matrix cell opens exactly the tokens it counts.
 */
export async function screener(snapshotId?: number, movedSince?: Date, then?: { id: number; scope: 'trending' | 'watch' | 'all' }): Promise<ScreenerResponse> {
  const snapshot = snapshotId === undefined ? await latestSnapshot() : (await snapshotHistory(snapshotId))[0];
  if (!snapshot) {
    return { meta: await meta(null), tokens: [], context: { volume24h: 0, volumeChange: null, newTokens48h: 0, zombieToReviving48h: 0, transitions48h: 0, headline: '', confirm: null } };
  }
  const now = snapshot.asOf.getTime();
  const [info, tokens, earlier, moves, briefMoves] = await Promise.all([
    meta(snapshot),
    rowsOf(snapshot.id, snapshot.asOf),
    snapshotNear(new Date(now - day), snapshot.asOf, 6 * 3600000),
    screenerTransitionCounts(new Date(now - 2 * day), snapshot.asOf),
    movedSince ? lifecycleMoves(movedSince, snapshot.asOf) : [],
  ]);
  // Liquidity Flow, docs/METHODOLOGY.md#liquidity-flow: the same pools `liquidityFlow.hours` earlier.
  const flowAt = await snapshotNear(new Date(now - methodology.liquidityFlow.hours * 3600000), snapshot.asOf,
    (methodology.liquidityFlow.hours - methodology.liquidityFlow.toleranceHours) * 3600000);
  const flowBefore = flowAt && flowWindowOk(snapshot.asOf, flowAt.asOf) ? { asOf: flowAt.asOf, rows: await rowsOf(flowAt.id) } : null;
  const flows = flowsOf(tokens, flowBefore, snapshot.asOf);
  const thenRows = (then ? await rowsOf(then.id) : []).filter((row) => then?.scope === 'all'
    || (row.trendingRank != null && (then?.scope !== 'watch' || watchable(row))));
  const thenState = new Map(thenRows.map((row) => [row.mint, row.state]));
  const briefByMint = new Map(briefMoves.map(({ mint, ...move }) => [mint, move]));
  const since = new Date(now - day);
  const seed = snapshot.asOf.toISOString();
  const inSnapshot = new Set(tokens.map((row) => row.mint));
  const churnSince = new Date(now - methodology.durability.churnHours * 3600000);
  const [held, allChecks] = await Promise.all([heldSince([...inSnapshot], snapshot.asOf), moveChecks(new Date(Math.min(since.getTime(), churnSince.getTime())), snapshot.asOf)]);
  const checks = allChecks.filter((check) => inSnapshot.has(check.mint) && Date.parse(check.at) > since.getTime());
  const churn = new Map<string, number>();
  for (const check of allChecks) if (inChurnWindow(Date.parse(check.at), now)) churn.set(check.mint, (churn.get(check.mint) ?? 0) + 1);
  // Same rule as Token Autopsy State Durability.
  const durabilityOf = (row: { mint: string; state: State }) => {
    const run = held.get(row.mint);
    return durabilityLevel({ state: row.state, observed: !!run, snapshots: run?.snapshots ?? 0,
      hours: run ? (now - Date.parse(run.since)) / 3600000 : null, recentMoves: churn.get(row.mint) ?? 0 });
  };
  // The newest move of each token in the window with what the next snapshot showed, for the segment summary.
  const lastCheck = new Map<string, typeof checks[number]>();
  for (const check of checks) if (!lastCheck.has(check.mint) || check.at > lastCheck.get(check.mint)!.at) lastCheck.set(check.mint, check);
  const confirm = confirmation(checks, since, seed, 'all');
  const moved = new Set(checks.map((c) => c.mint)).size;
  const classified = tokens.filter((row) => row.state !== 'Unknown').length;
  const read = confirm ? confirm.held + confirm.reverted + confirm.onward : 0;
  const headline = (moved && read
    ? say('SCR_HEADLINE', 'screener_headline', { moved: slot.count(moved), total: slot.count(tokens.length), held: slot.count(confirm!.held), read: slot.count(read) }, seed)
    : say('SCR_HEADLINE_QUIET', 'screener_headline', { total: slot.count(classified) }, seed)) ?? '';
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
  const outcomes = await outcomeTable(snapshot.asOf).catch(() => undefined);
  return {
    meta: info,
    snapshotId: snapshot.id,
    ...(outcomes ? { outcomes } : {}),
    // Same rule as the read: a reference position against each main pool reserve.
    // Trending tokens on the watchlist carry the same lens as a Daily Research row, ranked against this snapshot's trending set.
    tokens: tokens.map(({ transitionTo, ...row }) => {
      const asOf = snapshot.asOf.toISOString();
      const { share, level, impact } = referencePosition(row.metrics.reserveUsd, `${row.mint}|${asOf}|read`);
      const lastMove = row.previousState && transitionTo && row.changedAt
        ? { from: row.previousState, to: transitionTo, at: row.changedAt } : null;
      const lens = row.trendingRank != null && watchable(row) ? tokenLens(row, trending, snapshot.asOf) : undefined;
      const golden = goldenStage(row, `${row.mint}|${asOf}|golden`, row.state === 'Golden' ? row.changedAt : null);
      return { ...row, ...(golden ? { golden } : {}), liquidity: flows.get(row.mint), probe: { share, level, impact }, read: tokenRead({ token: row, lastMove, asOf }), briefMove: briefByMint.get(row.mint), ...(held.has(row.mint) ? { held: held.get(row.mint) } : {}), durability: durabilityOf(row), ...(lastCheck.has(row.mint) ? { moveCheck: (({ from, to, at, check }) => ({ from, to, at, check }))(lastCheck.get(row.mint)!) } : {}), ...(thenState.has(row.mint) ? { thenState: thenState.get(row.mint) } : {}), ...(lens ? { lens } : {}) };
    }),
    context: {
      volume24h,
      volumeChange,
      newTokens48h: tokens.filter((row) => (ageDays(row, now) ?? Infinity) <= 2).length,
      zombieToReviving48h: moves.reviving,
      transitions48h: moves.classified,
      headline,
      confirm,
    },
  };
}
