import { methodology as m } from '../../shared/methodology.ts';
import type { Autopsy, LifecycleRead, LineKind, State, StateGlossary, TokenRow, Transition } from '../../shared/types.ts';
import { constants, strongestHits } from './narratives.ts';
import { say, slot } from './render.ts';

const states: State[] = ['Alive', 'Declining', 'Zombie', 'Dormant', 'Reviving', 'Unknown'];

/** Plain-language tag and definition of every state, with methodology parameters in place of numbers. */
export function stateGlossary(seed: string): StateGlossary {
  return Object.fromEntries(states.map((state) => {
    const code = `PLAIN_${state.toUpperCase()}`;
    return [state, { tag: say(code, 'state_tag', {}, seed) ?? state, text: say(code, 'state_plain', constants, seed) ?? '' }];
  })) as StateGlossary;
}

const plainOf = (state: State, seed: string) => ({ state, ...stateGlossary(seed)[state] });
const exitKind = (level: Autopsy['exit']['level']): LineKind => (level === 'Unknown' ? 'caveat' : level === 'High' ? 'finding' : 'risk');

/**
 * Token read: the move (or the current state when there is none), the signals or rule reason behind it,
 * the metric pairs at the move and the top holder against the main pool reserve.
 */
export function tokenRead({ token, exit, lastMove, meta }: Pick<Autopsy, 'token' | 'exit' | 'lastMove' | 'meta'>): LifecycleRead {
  const seed = `${token.mint}|${meta.asOf}|read`;
  const moved = lastMove && lastMove.to === token.state ? lastMove : null;
  const ticker = slot.ticker(token.symbol || token.mint.slice(0, 6));
  const what = moved
    ? say('READ_TOKEN_MOVE', 'read_what', { ticker, from_state: slot.text(moved.from), state: slot.text(token.state), moved_at: slot.time(moved.at) }, seed)
    : say('READ_TOKEN_STATE', 'read_what', { ticker, state: slot.text(token.state), as_of: slot.time(meta.asOf) }, seed);
  const hits = token.state === 'Zombie' ? strongestHits(token.signals) : [];
  return {
    what: what ?? '',
    why: hits.length ? hits.slice(0, 3).map((hit) => hit.evidence) : [token.reason || token.why].filter(Boolean),
    pairs: (moved?.changes ?? []).filter((pair) => pair.before !== pair.after),
    position: exit.text || exit.headline || null,
    positionKind: exitKind(exit.level),
    plain: plainOf(token.state, seed),
  };
}

const median = (values: number[]) => {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};

/**
 * Market read for a set of tokens: `what` is the caller's move summary; why counts the most common Zombie signal
 * and names the largest moves; position sizes a reference position against every Zombie reserve.
 */
export function marketRead(rows: TokenRow[], moves: Transition[], what: string, seed: string): LifecycleRead {
  const zombies = rows.filter((row) => row.state === 'Zombie');
  const counts = new Map<string, number>();
  for (const row of zombies) for (const signal of row.signals) if (signal.hit) counts.set(signal.label, (counts.get(signal.label) ?? 0) + 1);
  const [signal, n] = [...counts].sort((a, b) => b[1] - a[1])[0] ?? [null, 0];
  const signalLine = signal ? say('READ_MKT_SIGNAL', 'read_why', { zombies: slot.count(zombies.length), signal: slot.text(signal.toLowerCase()), n: slot.count(n) }, seed) : null;
  // Moves into Zombie first, then the rest, largest 24h volume first.
  // Latest move per token (moves arrive newest first).
  const latest = moves.filter((move, index) => moves.findIndex((other) => other.mint === move.mint) === index);
  const ranked = [...latest].sort((a, b) => Number(b.to === 'Zombie') - Number(a.to === 'Zombie') || (b.volume24h ?? 0) - (a.volume24h ?? 0));
  const moveLines = ranked.slice(0, 2).map((move) => say('READ_MOVE_LINE', 'read_why', {
    ticker: slot.ticker(move.symbol), from_state: slot.text(move.from), state: slot.text(move.to), reason: slot.text(move.reason),
  }, seed));

  const reserves = zombies.map((row) => row.metrics.reserveUsd).filter((value): value is number => value != null && value > 0);
  const shares = reserves.map((reserve) => m.positionProbeUsd / reserve);
  const position = reserves.length
    ? say('READ_MKT_POSITION', 'read_position', {
      ...constants, probe_usd: slot.usd(m.positionProbeUsd), zombies: slot.count(reserves.length),
      n_thin: slot.count(shares.filter((share) => share > m.exit.high).length),
      n_low: slot.count(shares.filter((share) => share > m.exit.medium).length),
      median_reserve: slot.usd(median(reserves)),
    }, seed)
    : say('COV_READ_POSITION', 'read_position', {}, seed);
  return {
    what,
    why: [signalLine, ...moveLines].filter((line): line is string => !!line),
    pairs: [],
    position,
    positionKind: reserves.length ? 'risk' : 'caveat',
    plain: zombies.length ? plainOf('Zombie', seed) : null,
  };
}
