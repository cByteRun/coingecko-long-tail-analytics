import { methodology as m } from '../../shared/methodology.ts';
import type { LifecycleFeed, MoveEvent, SnapshotDelta, TokenRow } from '../../shared/types.ts';
import { say, slot } from '../copy/render.ts';
import { tally } from '../lifecycle/confirm.ts';
import { readCache } from '../read-cache.ts';
import { latestSnapshot, meta, moveChecks, recentTransitions, rowsOf, snapshotHistory, type SnapshotRef } from '../store.ts';

/**
 * The moves of the last `feed.hours` before a snapshot as events: each recorded move with what its first later
 * observation showed and when, the state now, and whether this snapshot recorded it. Shared by the Lifecycle Feed and
 * the Daily Research current read, so a count in one opens to the same tokens in the other. docs/CONCEPT.md#one-visit-four-questions
 */
export function moveEvents(snapshot: SnapshotRef) {
  // The events of a snapshot do not depend on the reader, so every feed variant and Daily Research share one read.
  return snapshotEvents(`${snapshot.id}|${snapshot.asOf.toISOString()}`, () => loadMoveEvents(snapshot));
}
const snapshotEvents = readCache<Awaited<ReturnType<typeof loadMoveEvents>>>(4, 30 * 60_000);

async function loadMoveEvents(snapshot: SnapshotRef) {
  const since = new Date(snapshot.asOf.getTime() - m.feed.hours * 3600000);
  const [moves, checks, rows, history] = await Promise.all([
    recentTransitions(m.feed.scan, since, undefined, snapshot.asOf, true),
    // The moves are read from `since` inclusive; the checks query excludes its start, so it opens a millisecond earlier.
    moveChecks(new Date(since.getTime() - 1), snapshot.asOf),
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
 * What is new for a returning reader, docs/CONCEPT.md#one-visit-four-questions: moves recorded after `readAt`, and
 * earlier moves whose first later read came after it. `readAt` is the newest snapshot the reader saw; it is kept in the
 * browser and sent with the request, never stored. A read older than the feed window counts from the window start.
 */
export function sinceRead(events: MoveEvent[], readAt: string, windowStart: string, at: string, hours: number, seed: string): NonNullable<LifecycleFeed['sinceRead']> & { marked: MoveEvent[] } {
  const from = readAt > windowStart ? readAt : windowStart;
  const marked = events.map((event): MoveEvent => {
    const time = new Date(event.at).toISOString();
    return time > from ? { ...event, sinceRead: 'move' } : event.checkedAt && event.checkedAt > from ? { ...event, sinceRead: 'outcome' } : event;
  });
  const fresh = marked.filter((event) => event.sinceRead);
  const added = fresh.filter((event) => event.sinceRead === 'move').length;
  const outcomes = tally(fresh.filter((event) => event.sinceRead === 'outcome').map((event) => event.check));
  const read = outcomes.held + outcomes.reverted + outcomes.onward;
  const slots = {
    read_at: slot.time(readAt), from: slot.time(from), at: slot.time(at), hours: slot.count(hours), added: slot.count(added), outcomes: slot.count(read),
    held: slot.count(outcomes.held), reverted: slot.count(outcomes.reverted), onward: slot.count(outcomes.onward),
  };
  const older = readAt <= windowStart;
  const code = readAt >= at ? 'FEED_READ_CURRENT' : !fresh.length ? 'FEED_READ_QUIET' : older ? 'FEED_READ_OLDER' : 'FEED_READ';
  // New outcomes first by when they were read, then new moves by when they were recorded: the latest change leads.
  const changedAt = (event: MoveEvent) => (event.sinceRead === 'outcome' ? event.checkedAt! : new Date(event.at).toISOString());
  return {
    readAt, from, older, added, outcomes,
    items: [...fresh].sort((a, b) => changedAt(b).localeCompare(changedAt(a))).slice(0, m.feed.limit),
    marked, text: say(code, 'feed_summary', slots, seed),
  };
}

/**
 * Lifecycle Feed, docs/CONCEPT.md#one-visit-four-questions: the newest moves between classified states with the reason recorded at the
 * move and what the token's next snapshot showed. `mints` narrows the feed to the reader's Watchlist; the list never
 * leaves this request. Every count of the summary is taken in the selected scope.
 */
export async function lifecycleFeed(scope: 'trending' | 'all', mints?: Set<string>, readAt?: string): Promise<LifecycleFeed> {
  const snapshot = await latestSnapshot();
  const info = await meta(snapshot);
  if (!snapshot) return { meta: info, scope, since: null, items: [], snapshot: null, text: [] };
  const { since, at, previous, events, now } = await moveEvents(snapshot);
  const inScope = (mint: string) => (!mints || mints.has(mint)) && (scope === 'all' || now.get(mint)?.trendingRank != null);
  const scoped = events.filter((event) => inScope(event.mint));
  const seedRead = `${at}|feed|${scope}|read`;
  const read = readAt ? sinceRead(scoped, readAt, since.toISOString(), at, m.feed.hours, seedRead) : null;
  const items = (read?.marked ?? scoped).slice(0, m.feed.limit);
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
  return { meta: info, scope, since: since.toISOString(), items, snapshot: delta, text,
    ...(read ? { sinceRead: { readAt: read.readAt, from: read.from, older: read.older, added: read.added, outcomes: read.outcomes, items: read.items, text: read.text } } : {}) };
}
