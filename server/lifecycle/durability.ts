import { methodology as m } from '../../shared/methodology.ts';
import type { DurabilityLevel, State, StateDurability } from '../../shared/types.ts';
import { say, slot } from '../copy/render.ts';
import { moveCheck, type MoveTally } from './confirm.ts';

/**
 * State Durability, docs/METHODOLOGY.md#state-durability. Exit Capacity says how much of the reserve a position takes;
 * State Durability says how far the current state can be relied on: how long it has held, whether the token keeps
 * moving, and how often the same move held across the stored history. It counts snapshots and moves; it is not a probability.
 */
export function durabilityLevel({ state, observed, snapshots, hours, recentMoves }: {
  state: State; observed: boolean; snapshots: number; hours: number | null; recentMoves: number;
}): DurabilityLevel {
  const d = m.durability;
  if (!observed || state === 'Unknown') return 'Unknown';
  if (recentMoves >= d.churnMoves) return 'Unsettled';
  if (snapshots === 0) return 'New';
  if (snapshots >= d.settledSnapshots && (hours ?? 0) >= d.settledHours) return 'Settled';
  return 'Holding';
}

/**
 * A move counts toward churn when it was recorded within the last `durability.churnHours` before `now`, the end excluded:
 * a move exactly `churnHours` old has left the window. Token Autopsy and the Token Screener chip use this one test.
 */
export const inChurnWindow = (at: number, now: number) => at <= now && now - at < m.durability.churnHours * 3600000;

/** Moves between classified states, newest first, with their time. */
export interface DurabilityMove { from: State; to: State; at: string }

export function stateDurability({ state, history, moves, base, asOf, seed, focus, after = [], taken = null }: {
  state: State;
  /** Stored observations up to the viewed snapshot, oldest first. */
  history: { asOf: Date; state: State }[];
  /** Recorded moves of the token up to the viewed snapshot, newest first. */
  moves: DurabilityMove[];
  /** Tally of the last move's type over the stored history, or null without a move. */
  base: (MoveTally & { since: string | null }) | null;
  asOf: string | null;
  seed: string;
  /** The classified move the page explains, when a finding names one; otherwise the last classified move is read. */
  focus?: DurabilityMove | null;
  /** Moves recorded after the viewed snapshot, newest first: what came after the move in focus. */
  after?: DurabilityMove[];
  /** Snapshots taken after the start of the current run up to the viewed one, read or not; null when not counted. */
  taken?: number | null;
}): StateDurability {
  const now = asOf ? Date.parse(asOf) : history.at(-1)?.asOf.getTime() ?? null;
  const classified = moves.filter((move) => move.from !== 'Unknown' && move.to !== 'Unknown');
  const recentMoves = now == null ? 0 : classified.filter((move) => inChurnWindow(Date.parse(move.at), now)).length;
  // The current run starts at the last move into the current state, else at the first observation.
  const last = moves[0] && moves[0].to === state ? moves[0] : null;
  const start = last ? Date.parse(last.at) : history[0]?.asOf.getTime() ?? null;
  const later = start == null ? [] : history.filter((row) => row.asOf.getTime() > start);
  const snapshots = later.length;
  const hours = start != null && now != null ? Math.round((now - start) / 360000) / 10 : null;
  const level = durabilityLevel({ state, observed: history.length > 0, snapshots, hours, recentMoves });

  const lastClassified = focus && focus.from !== 'Unknown' && focus.to !== 'Unknown' ? focus : classified[0] ?? null;
  // Three readings of the move, each with its own time: the next snapshot, any later move, and the move type's base rate.
  const nextRow = lastClassified ? history.find((row) => row.asOf.getTime() > Date.parse(lastClassified.at)) ?? null : null;
  const next = nextRow?.state ?? null;
  const laterMoves = lastClassified
    ? [...after, ...moves].filter((move) => Date.parse(move.at) > Date.parse(lastClassified.at) && move.from !== 'Unknown' && move.to !== 'Unknown')
    : [];
  const move = lastClassified ? {
    from: lastClassified.from, to: lastClassified.to, at: lastClassified.at, check: moveCheck(lastClassified.from, lastClassified.to, next),
    next: nextRow ? { at: nextRow.asOf.toISOString(), state: nextRow.state, hours: Math.round((nextRow.asOf.getTime() - Date.parse(lastClassified.at)) / 360000) / 10 } : null,
    later: laterMoves[0] ? { n: laterMoves.length, from: laterMoves[0].from, to: laterMoves[0].to, at: laterMoves[0].at } : null,
  } : null;
  const read = base ? base.held + base.reverted + base.onward : 0;

  const d = m.durability;
  const at = start != null ? new Date(start).toISOString() : null;
  const head = say(`DUR_${level.toUpperCase()}`, 'autopsy_durability', {
    state: slot.text(state), at: slot.time(at), snapshots: slot.count(snapshots), hours: slot.num(hours),
    settled_snapshots: slot.count(d.settledSnapshots), settled_hours: slot.count(d.settledHours),
    moves: slot.count(recentMoves), churn_hours: slot.count(d.churnHours),
  }, seed);
  const pair = move ? { from: slot.text(move.from), to: slot.text(move.to), at: slot.time(move.at) } : null;
  const own = move && move.check !== 'pending' ? say(`DUR_MOVE_${move.check.toUpperCase()}`, 'autopsy_durability', {
    ...pair!, next_at: slot.time(move.next?.at), next_hours: slot.num(move.next?.hours), next_state: slot.text(move.next?.state),
  }, seed) : null;
  const onward = move?.later ? say('DUR_LATER', 'autopsy_durability', {
    ...pair!, n: slot.count(move.later.n), later_from: slot.text(move.later.from), later_to: slot.text(move.later.to), later_at: slot.time(move.later.at),
  }, seed) : null;
  // A run counts the snapshots that read the token; snapshots that missed it are a coverage gap, said apart.
  const missing = taken != null ? Math.max(0, taken - snapshots) : 0;
  const gaps = missing > 0 && at ? say('COV_DUR_GAPS', 'autopsy_durability', { missing: slot.count(missing), taken: slot.count(taken), at: slot.time(at) }, seed) : null;
  const rate = move && base
    ? read >= m.confirmMin
      ? say('DUR_BASE', 'autopsy_durability', { ...pair!, since: slot.time(base.since), held: slot.count(base.held), read: slot.count(read) }, seed)
      : say('COV_DUR_BASE_THIN', 'autopsy_durability', { ...pair!, read: slot.count(read), min: slot.count(m.confirmMin) }, seed)
    : null;
  return {
    level, state, since: at, snapshots, taken: taken ?? null, hours, recentMoves, move,
    base: base && move ? { held: base.held, read, since: base.since } : null,
    // The run and its coverage; the move's own readings travel apart, so a screen shows each once.
    text: [head, gaps].filter((line): line is string => !!line),
    outcome: [own, onward, rate].filter((line): line is string => !!line),
  };
}
