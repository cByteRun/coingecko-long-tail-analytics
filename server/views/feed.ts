import { methodology as m } from '../../shared/methodology.ts';
import type { LifecycleFeed, MoveEvent, SnapshotDelta, TokenRow } from '../../shared/types.ts';
import { say, slot } from '../copy/render.ts';
import { tally } from '../lifecycle/confirm.ts';
import { latestSnapshot, meta, moveChecks, recentTransitions, rowsOf, snapshotHistory, type SnapshotRef } from '../store.ts';

/**
 * The moves of the last `feed.hours` before a snapshot as events: each recorded move with what its first later
 * observation showed and when, the state now, and whether this snapshot recorded it. Shared by the Lifecycle Feed and
 * the Daily Research current read, so a count in one opens to the same tokens in the other. docs/LIFECYCLE_FEED.md
 */
export async function moveEvents(snapshot: SnapshotRef) {
  const since = new Date(snapshot.asOf.getTime() - m.feed.hours * 3600000);
  const [moves, checks, rows, history] = await Promise.all([
    recentTransitions(m.feed.scan, since, undefined, snapshot.asOf, true),
    moveChecks(since, snapshot.asOf),
    rowsOf(snapshot.id, snapshot.asOf),
    snapshotHistory(),
  ]);
  const now = new Map<string, TokenRow>(rows.map((row) => [row.mint, row]));
  const at = snapshot.asOf.toISOString();
  const outcome = new Map(checks.map((check) => [`${check.mint}|${check.at}`, check]));
  // One event per recorded move: a token and a time identify it, so a move is never listed twice.
  const events: MoveEvent[] = moves.map((move) => {
    const check = outcome.get(`${move.mint}|${new Date(move.at).toISOString()}`);
    return { ...move, check: check?.check ?? 'pending', checkedAt: check?.check && check.check !== 'pending' ? check.nextAt : null, stateNow: now.get(move.mint)?.state ?? null, isNew: move.at === at };
  });
  const previous = history.find((row) => row.asOf < snapshot.asOf)?.asOf.toISOString() ?? null;
  return { since, at, previous, events, rows, now };
}

/** What the snapshot did to a list of events: moves it recorded, and earlier moves whose first later read is this snapshot. */
export function snapshotDelta(events: MoveEvent[], at: string, previous: string | null): SnapshotDelta {
  return { at, previous, added: events.filter((event) => event.isNew).length, reread: tally(events.filter((event) => event.checkedAt === at).map((event) => event.check)) };
}

/** The snapshot line shared by the feed: what changed in it, or that nothing did, with its time. */
function snapshotLine(delta: SnapshotDelta, seed: string) {
  const reread = delta.reread.held + delta.reread.reverted + delta.reread.onward;
  const slots = {
    at: slot.time(delta.at), previous: slot.time(delta.previous), added: slot.count(delta.added), reread: slot.count(reread),
    held: slot.count(delta.reread.held), reverted: slot.count(delta.reread.reverted), onward: slot.count(delta.reread.onward),
  };
  const code = reread ? 'FEED_SNAPSHOT' : delta.added ? 'FEED_SNAPSHOT_ADDED' : 'FEED_SNAPSHOT_QUIET';
  return say(code, 'feed_summary', slots, seed);
}

/**
 * Lifecycle Feed, docs/LIFECYCLE_FEED.md: the newest moves between classified states with the reason recorded at the
 * move and what the token's next snapshot showed. `mints` narrows the feed to the reader's Watchlist; the list never
 * leaves this request. Every count of the summary is taken in the selected scope.
 */
export async function lifecycleFeed(scope: 'trending' | 'all', mints?: Set<string>): Promise<LifecycleFeed> {
  const snapshot = await latestSnapshot();
  const info = await meta(snapshot);
  if (!snapshot) return { meta: info, scope, since: null, items: [], snapshot: null, text: [] };
  const { since, at, previous, events, now } = await moveEvents(snapshot);
  const inScope = (mint: string) => (!mints || mints.has(mint)) && (scope === 'all' || now.get(mint)?.trendingRank != null);
  const scoped = events.filter((event) => inScope(event.mint));
  const items = scoped.slice(0, m.feed.limit);
  const t = tally(scoped.map((item) => item.check));
  const delta = snapshotDelta(scoped, at, previous);
  const seed = `${at}|feed|${scope}`;
  const text = [
    scoped.length
      ? say('FEED_SUMMARY', 'feed_summary', {
        moves: slot.count(scoped.length), hours: slot.count(m.feed.hours), held: slot.count(t.held), reverted: slot.count(t.reverted),
        onward: slot.count(t.onward), pending: slot.count(t.pending),
      }, seed)
      : say('FEED_QUIET', 'feed_summary', { hours: slot.count(m.feed.hours) }, seed),
    snapshotLine(delta, seed),
  ].filter((line): line is string => !!line);
  return { meta: info, scope, since: since.toISOString(), items, snapshot: delta, text };
}
