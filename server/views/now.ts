import { methodology as m } from '../../shared/methodology.ts';
import type { MoveEvent, ResearchNow } from '../../shared/types.ts';
import { say, slot } from '../copy/render.ts';
import { byMove, tally } from '../lifecycle/confirm.ts';
import { latestSnapshot, rowsOf, snapshotNear } from '../store.ts';
import { moveEvents, snapshotDelta } from './feed.ts';

/**
 * Daily Research, the read of the newest snapshot: docs/DAILY_RESEARCH.md#the-current-read. It answers "what changed on
 * the market, and what became of the earlier moves?" from the same move events as the Lifecycle Feed (trending scope),
 * rendered on request with the snapshot as seed. The headline is chosen in a fixed order:
 * 1. `outcome`: at least `confirmMin` moves of the window were read again, so their outcome leads;
 * 2. `top_move`: moves exist but too few were read again, so the most common move type leads, with the coverage line;
 * 3. `quiet`: no move between classified states in the window.
 */
/** The headline rule: outcome when at least `confirmMin` moves were read again, else the most common move, else quiet. */
export function currentLead(moves: number, read: number): ResearchNow['lead'] {
  return !moves ? 'quiet' : read >= m.confirmMin ? 'outcome' : 'top_move';
}

export async function researchNow(): Promise<ResearchNow | null> {
  const snapshot = await latestSnapshot();
  if (!snapshot) return null;
  const { since, at, previous, events, rows } = await moveEvents(snapshot);
  const trending = rows.filter((row) => row.trendingRank != null);
  const inView = new Set(trending.map((row) => row.mint));
  const scoped = events.filter((event) => inView.has(event.mint));
  const t = tally(scoped.map((event) => event.check));
  const read = t.held + t.reverted + t.onward;
  const [type] = byMove(scoped);
  const top = type ? { from: type.from, to: type.to, count: type.held + type.reverted + type.onward + type.pending, read: type.held + type.reverted + type.onward, held: type.held } : null;
  const lead = currentLead(scoped.length, read);

  // The market line compares the Zombie share with the stored snapshot nearest to a day earlier.
  const day = await snapshotNear(new Date(snapshot.asOf.getTime() - m.feed.hours * 3600000), snapshot.asOf, (m.feed.hours / 2) * 3600000);
  const dayTrending = day ? (await rowsOf(day.id, day.asOf)).filter((row) => row.trendingRank != null) : [];
  const zombies = {
    now: trending.filter((row) => row.state === 'Zombie').length, tokens: trending.length,
    day: dayTrending.length ? dayTrending.filter((row) => row.state === 'Zombie').length : null,
    dayTokens: dayTrending.length || null, dayAt: dayTrending.length ? day!.asOf.toISOString() : null,
  };
  const delta = snapshotDelta(scoped, at, previous);

  const seed = `${at}|research-now`;
  const hours = slot.count(m.feed.hours);
  const pair = top ? { from: slot.text(top.from), to: slot.text(top.to) } : {};
  const lines = lead === 'outcome' ? [
    say('NOW_OUTCOME', 'research_now', { read: slot.count(read), hours, held: slot.count(t.held), reverted: slot.count(t.reverted), onward: slot.count(t.onward) }, seed),
    top && top.read ? say('NOW_TOP_HELD', 'research_now', { ...pair, held: slot.count(top.held), read: slot.count(top.read) }, seed) : null,
  ] : lead === 'top_move' ? [
    say('NOW_TOP_MOVE', 'research_now', { ...pair, count: slot.count(top!.count), hours, total: slot.count(scoped.length) }, seed),
    say('COV_NOW_THIN', 'research_now', { read: slot.count(read), total: slot.count(scoped.length), min: slot.count(m.confirmMin) }, seed),
  ] : [
    say('NOW_QUIET', 'research_now', { hours, tokens: slot.count(trending.length) }, seed),
  ];
  const reread = delta.reread.held + delta.reread.reverted + delta.reread.onward;
  const [market, change] = [
    trending.length ? say('NOW_ZOMBIE', 'research_now', {
      zombies: slot.count(zombies.now), tokens: slot.count(zombies.tokens), share: slot.pct(zombies.now / zombies.tokens),
      zombies_day: slot.count(zombies.day), tokens_day: slot.count(zombies.dayTokens),
      share_day: slot.pct(zombies.day != null && zombies.dayTokens ? zombies.day / zombies.dayTokens : null), day_at: slot.time(zombies.dayAt),
    }, seed) : null,
    delta.added || reread
      ? say('NOW_SNAPSHOT', 'research_now', { at: slot.time(at), added: slot.count(delta.added), reread: slot.count(reread), held: slot.count(delta.reread.held) }, seed)
      : say('NOW_SNAPSHOT_QUIET', 'research_now', { at: slot.time(at), previous: slot.time(previous) }, seed),
  ];

  // Evidence: the moves the headline counts. An outcome-led read lists one move per outcome (went back, moved on,
  // held), newest of each, then fills by the same order; a top-move read lists that move type, newest first.
  const rank: Record<MoveEvent['check'], number> = { reverted: 0, onward: 1, held: 2, pending: 3 };
  const evidence = lead === 'outcome' ? pickOutcomes(scoped, rank, m.researchNow.evidence)
    : scoped.filter((event) => top && event.from === top.from && event.to === top.to).slice(0, m.researchNow.evidence);

  return {
    asOf: at, snapshotId: snapshot.id, lead,
    window: { since: since.toISOString(), hours: m.feed.hours, moves: scoped.length, tally: t },
    top, zombies, snapshot: delta,
    evidence: evidence.map(({ moveEvidence: _moveEvidence, ...event }) => event),
    text: { headline: lines.filter((line): line is string => !!line), market: market ?? null, change: change ?? null },
  };
}

/** One read-again move per outcome kind in `rank` order, newest of each, then the rest in the same order, up to `limit`. */
export function pickOutcomes(events: MoveEvent[], rank: Record<MoveEvent['check'], number>, limit: number): MoveEvent[] {
  const read = events.filter((event) => event.check !== 'pending')
    .sort((a, b) => rank[a.check] - rank[b.check] || Date.parse(b.at) - Date.parse(a.at));
  const firsts = read.filter((event, index) => read.findIndex((other) => other.check === event.check) === index);
  return [...firsts, ...read.filter((event) => !firsts.includes(event))].slice(0, limit);
}
