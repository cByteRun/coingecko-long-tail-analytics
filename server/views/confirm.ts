import { methodology as m } from '../../shared/methodology.ts';
import type { MoveConfirmation } from '../../shared/types.ts';
import { say, slot } from '../copy/render.ts';
import { byMove, tally, type MoveCheck } from '../lifecycle/confirm.ts';
import type { State } from '../../shared/types.ts';

/** The population a confirmation counts, named in its text so a rate is never read against another sample. */
export type ConfirmScope = 'trending' | 'all' | 'watch';
const scopeName: Record<ConfirmScope, string> = { trending: 'CoinGecko trending tokens', all: 'all observed tokens', watch: 'Snapshot Watchlist tokens' };

/**
 * Move confirmation with its generated reading. The weakest move is named only with at least `confirmMin` moves read again.
 * `scope` names the tokens the checks were taken from: State Durability's base rate counts all observed tokens over the
 * whole history, so the same move type can read differently here.
 */
export function confirmation(checks: { from: State; to: State; check: MoveCheck }[], since: Date, seed: string, scope: ConfirmScope): MoveConfirmation | null {
  if (!checks.length) return null;
  const t = tally(checks.map((c) => c.check));
  const moves = byMove(checks);
  const read = t.held + t.reverted + t.onward;
  const readOf = (row: { held: number; reverted: number; onward: number }) => row.held + row.reverted + row.onward;
  const weakest = moves.filter((row) => readOf(row) >= m.confirmMin).sort((a, b) => a.held / readOf(a) - b.held / readOf(b))[0];
  const text = [
    read ? say('CONF_SUMMARY', 'pulse_confirm', { scope: slot.text(scopeName[scope]), read: slot.count(read), since: slot.time(since), held: slot.count(t.held), reverted: slot.count(t.reverted), onward: slot.count(t.onward) }, seed) : null,
    weakest && weakest.held < readOf(weakest) ? say('CONF_WEAKEST', 'pulse_confirm', { scope: slot.text(scopeName[scope]), since: slot.time(since), from: slot.text(weakest.from), to: slot.text(weakest.to), held: slot.count(weakest.held), read: slot.count(readOf(weakest)) }, seed) : null,
    t.pending ? say('COV_CONF_PENDING', 'pulse_confirm', { pending: slot.count(t.pending) }, seed) : null,
  ].filter((line): line is string => !!line);
  return { since: since.toISOString(), ...t, byMove: moves, text };
}
