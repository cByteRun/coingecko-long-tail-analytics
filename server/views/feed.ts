import { methodology as m } from '../../shared/methodology.ts';
import type { LifecycleFeed } from '../../shared/types.ts';
import { say, slot } from '../copy/render.ts';
import { tally } from '../lifecycle/confirm.ts';
import { latestSnapshot, meta, moveChecks, recentTransitions, rowsOf } from '../store.ts';

/**
 * Lifecycle Feed, docs/METHODOLOGY.md#lifecycle-feed: the newest moves between classified states with the reason
 * recorded at the move and what the token's next snapshot showed. Moves and outcomes come from the same stored
 * transitions as Market Pulse move confirmation and the State Transition Matrix.
 */
/** `mints` narrows the feed to the reader's Watchlist; the list never leaves this request. */
export async function lifecycleFeed(scope: 'trending' | 'all', mints?: Set<string>): Promise<LifecycleFeed> {
  const snapshot = await latestSnapshot();
  const info = await meta(snapshot);
  if (!snapshot) return { meta: info, scope, since: null, items: [], text: [] };
  const since = new Date(snapshot.asOf.getTime() - m.feed.hours * 3600000);
  const [moves, checks, rows] = await Promise.all([
    recentTransitions(m.feed.scan, since, undefined, snapshot.asOf, true),
    moveChecks(since, snapshot.asOf),
    rowsOf(snapshot.id, snapshot.asOf),
  ]);
  const now = new Map(rows.map((row) => [row.mint, row]));
  const inScope = (mint: string) => (!mints || mints.has(mint)) && (scope === 'all' || now.get(mint)?.trendingRank != null);
  const outcome = new Map(checks.map((check) => [`${check.mint}|${check.at}`, check.check]));
  const items = moves.filter((move) => inScope(move.mint)).slice(0, m.feed.limit).map((move) => ({
    ...move, check: outcome.get(`${move.mint}|${new Date(move.at).toISOString()}`) ?? 'pending' as const,
    stateNow: now.get(move.mint)?.state ?? null,
  }));
  const t = tally(items.map((item) => item.check));
  const seed = `${snapshot.asOf.toISOString()}|feed|${scope}`;
  const text = [
    items.length
      ? say('FEED_SUMMARY', 'feed_summary', {
        moves: slot.count(items.length), hours: slot.count(m.feed.hours), held: slot.count(t.held), reverted: slot.count(t.reverted),
        onward: slot.count(t.onward), pending: slot.count(t.pending),
      }, seed)
      : say('FEED_QUIET', 'feed_summary', { hours: slot.count(m.feed.hours) }, seed),
  ].filter((line): line is string => !!line);
  return { meta: info, scope, since: since.toISOString(), items, text };
}
