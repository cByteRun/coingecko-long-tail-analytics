import type { State } from '../../shared/types.ts';

/**
 * Move confirmation, docs/METHODOLOGY.md#move-confirmation. A recorded move between two classified states is read
 * against the token's next observation: `held` when the next observation keeps the new state, `reverted` when it is
 * back in the state the move left, `onward` when it is a third state, `pending` when there is no later observation yet.
 * A next observation that is Unknown is a data gap and leaves the move pending.
 */
export type MoveCheck = 'held' | 'reverted' | 'onward' | 'pending';

export function moveCheck(from: State, to: State, next: State | null | undefined): MoveCheck {
  if (!next || next === 'Unknown') return 'pending';
  if (next === to) return 'held';
  if (next === from) return 'reverted';
  return 'onward';
}

export interface MoveTally { held: number; reverted: number; onward: number; pending: number }

export function tally(checks: MoveCheck[]): MoveTally {
  const result: MoveTally = { held: 0, reverted: 0, onward: 0, pending: 0 };
  for (const check of checks) result[check]++;
  return result;
}

/** Tally by move type, most frequent first. */
export function byMove<T extends { from: State; to: State; check: MoveCheck }>(checks: T[]) {
  const groups = new Map<string, { from: State; to: State } & MoveTally>();
  for (const c of checks) {
    const key = `${c.from}>${c.to}`;
    const entry = groups.get(key) ?? { from: c.from, to: c.to, held: 0, reverted: 0, onward: 0, pending: 0 };
    entry[c.check]++;
    groups.set(key, entry);
  }
  return [...groups.values()].sort((a, b) => (b.held + b.reverted + b.onward + b.pending) - (a.held + a.reverted + a.onward + a.pending));
}
