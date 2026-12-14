import { methodology as m } from '../../shared/methodology.ts';
import type { MoveTally, SegmentKind, SegmentMetric, SegmentMoves, State, TokenRow } from '../../shared/types.ts';
import { say, slot } from '../copy/render.ts';
import { tally, type MoveCheck } from '../lifecycle/confirm.ts';

/**
 * Lifecycle moves by sector and launchpad, docs/METHODOLOGY.md#lifecycle-moves-by-segment. For each segment of the
 * view: how many of its tokens moved between classified states in the window, into which state, and what became of
 * its moves at their first later read. Market Pulse uses it to say which segment to open in Token Screener and why;
 * the state mix of the snapshot stays in Lifecycle mix.
 */
const read = (t: MoveTally) => t.held + t.reverted + t.onward;
const rate = (part: number, total: number) => (total > 0 ? part / total : null);

export function segmentMoves(
  rows: TokenRow[],
  /** The latest move per token in the window. */
  moves: { mint: string; to: State }[],
  /** Every move in the window with its first later read. */
  checks: { mint: string; check: MoveCheck }[],
  key: (row: TokenRow) => string,
): SegmentMoves[] {
  const groups = new Map<string, Set<string>>();
  for (const row of rows) {
    const name = key(row);
    if (name === 'Unclassified') continue;
    groups.set(name, (groups.get(name) ?? new Set()).add(row.mint));
  }
  return [...groups].map(([name, mints]) => {
    const own = moves.filter((move) => mints.has(move.mint));
    const into: Partial<Record<State, number>> = {};
    for (const move of own) into[move.to] = (into[move.to] ?? 0) + 1;
    const outcomes = tally(checks.filter((check) => mints.has(check.mint)).map((check) => check.check));
    return {
      name, tokens: mints.size, moved: own.length, into, outcomes,
      comparable: mints.size >= m.segments.minTokens,
      readable: read(outcomes) >= m.segments.minRead,
    };
  }).sort((a, b) => b.tokens - a.tokens);
}

/**
 * One finding per kind and metric. `moved`: the comparable segment whose tokens moved most often; `held`: the
 * segment whose moves held least often when read again; `zombie`: the segment that sent the largest share of its tokens
 * into Zombie. Each names both counts and the view's own rate, so a large segment does not read as the most unstable
 * by size alone.
 */
export interface ViewTotals { tokens: number; moved: number; zombie: number; held: number; read: number }

/** The totals of the whole view, Unclassified tokens included: the "across the view" figures every finding compares with. */
export function viewTotals(rows: { mint: string }[], moves: { mint: string; to: State }[], checks: { mint: string; check: MoveCheck }[]): ViewTotals {
  const mints = new Set(rows.map((row) => row.mint));
  const own = moves.filter((move) => mints.has(move.mint));
  const outcomes = tally(checks.filter((check) => mints.has(check.mint)).map((check) => check.check));
  return { tokens: mints.size, moved: own.length, zombie: own.filter((move) => move.to === 'Zombie').length, held: outcomes.held, read: read(outcomes) };
}

export function segmentFindings(segments: SegmentMoves[], kind: SegmentKind, since: string, seed: string, view?: ViewTotals): Record<SegmentMetric, string> {
  // Without the view, the named segments are summed; Unclassified tokens are then missing from "across the view".
  const all = view ?? segments.reduce((sum, row) => ({
    tokens: sum.tokens + row.tokens, moved: sum.moved + row.moved, zombie: sum.zombie + (row.into.Zombie ?? 0),
    held: sum.held + row.outcomes.held, read: sum.read + read(row.outcomes),
  }), { tokens: 0, moved: 0, zombie: 0, held: 0, read: 0 });
  const base = {
    kind: slot.text(kind), since: slot.time(since), min: slot.count(m.segments.minTokens), min_read: slot.count(m.segments.minRead),
    all_tokens: slot.count(all.tokens), all_moved: slot.count(all.moved), all_moved_share: slot.pct(rate(all.moved, all.tokens)),
    all_zombie: slot.count(all.zombie), all_zombie_share: slot.pct(rate(all.zombie, all.tokens)),
    all_held: slot.count(all.held), all_read: slot.count(all.read), all_held_share: slot.pct(rate(all.held, all.read)),
  };
  const comparable = segments.filter((row) => row.comparable);
  const readable = segments.filter((row) => row.readable);
  const top = <T,>(list: T[], value: (row: T) => number | null, lowest = false) =>
    [...list].sort((a, b) => ((lowest ? 1 : -1) * ((value(a) ?? 0) - (value(b) ?? 0))))[0];
  const quiet = !all.moved;
  // One comparable segment is the view itself: say its counts and that there is nothing to compare it with.
  if (!quiet && comparable.length === 1) {
    const [only] = comparable;
    const text = say('COV_SEG_ONE', 'pulse_segment', {
      ...base, segment: slot.text(only.name), moved: slot.count(only.moved), tokens: slot.count(only.tokens), share: slot.pct(rate(only.moved, only.tokens)),
      held: read(only.outcomes) ? slot.count(only.outcomes.held) : null, read: read(only.outcomes) ? slot.count(read(only.outcomes)) : null,
    } as never, `${seed}|${kind}|one`) ?? '';
    return { moved: text, held: text, zombie: text };
  }
  const moved = top(comparable, (row) => rate(row.moved, row.tokens));
  const zombie = top(comparable.filter((row) => (row.into.Zombie ?? 0) > 0), (row) => rate(row.into.Zombie ?? 0, row.tokens));
  const held = readable.length >= 2 ? top(readable, (row) => rate(row.outcomes.held, read(row.outcomes)), true) : undefined;
  const line = (code: string, slots: Record<string, unknown>) => say(code, 'pulse_segment', { ...base, ...slots } as never, `${seed}|${kind}|${code}`) ?? '';
  return {
    moved: quiet ? line('SEG_QUIET', {}) : !moved ? line('COV_SEG_THIN', {})
      : line('SEG_MOVED', { segment: slot.text(moved.name), moved: slot.count(moved.moved), tokens: slot.count(moved.tokens), share: slot.pct(rate(moved.moved, moved.tokens)), zombie_in: moved.into.Zombie ? slot.count(moved.into.Zombie) : null }),
    held: quiet ? line('SEG_QUIET', {}) : !held ? line('COV_SEG_UNREAD', {})
      : line('SEG_HELD', { segment: slot.text(held.name), held: slot.count(held.outcomes.held), read: slot.count(read(held.outcomes)), share: slot.pct(rate(held.outcomes.held, read(held.outcomes))), reverted: slot.count(held.outcomes.reverted) }),
    zombie: quiet ? line('SEG_QUIET', {}) : !zombie ? line('SEG_NO_ZOMBIE', {})
      : line('SEG_ZOMBIE', { segment: slot.text(zombie.name), zombie_in: slot.count(zombie.into.Zombie ?? 0), tokens: slot.count(zombie.tokens), share: slot.pct(rate(zombie.into.Zombie ?? 0, zombie.tokens)) }),
  };
}
