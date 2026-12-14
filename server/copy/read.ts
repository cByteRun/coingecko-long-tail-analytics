import { methodology as m } from '../../shared/methodology.ts';
import type { Autopsy, ExitLevel, LifecycleRead, LineKind, ReadVisual, State, StateGlossary, TokenRow, Transition } from '../../shared/types.ts';
import { constants, strongestHits } from './narratives.ts';
import { say, slot, type Slots } from './render.ts';
import { exitLevel, probeExit } from '../exit.ts';

export { exitLevel, probeExit };

const states: State[] = ['Golden', 'Alive', 'Declining', 'Zombie', 'Dormant', 'Reviving', 'Unknown'];


/** Plain-language tag and definition of every state, with methodology parameters in place of numbers. */
export function stateGlossary(seed: string): StateGlossary {
  return Object.fromEntries(states.map((state) => {
    const code = `PLAIN_${state.toUpperCase()}`;
    return [state, { tag: say(code, 'state_tag', {}, seed) ?? state, text: say(code, 'state_plain', constants, seed) ?? '' }];
  })) as StateGlossary;
}

const plainOf = (state: State, seed: string) => ({ state, ...stateGlossary(seed)[state] });
const exitKind = (level: ExitLevel): LineKind => (level === 'Unknown' ? 'caveat' : level === 'High' ? 'finding' : 'risk');
const tag = (code: string, slots: Slots, seed: string) => say(code, 'read_tag', slots, seed);

/** Notices a read must carry: the Zombie heuristic and the estimate-by-reserve clause. */
function notices(zombie: boolean, exit: boolean, seed: string) {
  return [zombie ? say('NOTE_ZOMBIE', 'notice', {}, seed) : null, exit ? say('NOTE_EXIT', 'notice', {}, seed) : null]
    .filter((note): note is string => !!note);
}

interface TokenInput {
  token: TokenRow;
  lastMove: (Pick<Transition, 'from' | 'to' | 'at'> & Partial<Pick<Transition, 'changes'>>) | null;
  asOf: string | null;
  /** The move was named by a finding: it is read even when a later move left its state. */
  pinned?: boolean;
  /** Holder position from Token Autopsy; without it the read sizes a reference position against the reserve. */
  exit?: Pick<Autopsy['exit'], 'level' | 'shareOfReserve' | 'text' | 'headline'>;
}

export function referencePosition(reserve: number | null, seed: string) {
  const probe = probeExit(reserve);
  const slots: Slots = {
    ...constants, probe_usd: slot.usd(probe.usd), probe_share: slot.pct(probe.share),
    reserve_usd: slot.usd(reserve), level: slot.text(probe.level),
    high_usd: slot.usd(reserve == null ? null : reserve * m.exit.high),
    medium_usd: slot.usd(reserve == null ? null : reserve * m.exit.medium),
  };
  const impact = say(`READ_PROBE_${probe.level.toUpperCase()}`, 'read_position', slots, seed) ?? '';
  const overview = probe.level === 'Unknown' ? null : say('READ_TOKEN_PROBE', 'read_position', slots, seed);
  return { ...probe, impact, text: [overview, impact].filter(Boolean).join(' ') };
}

/**
 * Token read: the move (or the current state when there is none), the signals or rule reason behind it,
 * the metric pairs at the move and a position against the main pool reserve.
 */
export function tokenRead({ token, lastMove, asOf, exit, pinned = false }: TokenInput): LifecycleRead {
  const seed = `${token.mint}|${asOf}|read`;
  const moved = lastMove && (pinned || lastMove.to === token.state) ? lastMove : null;
  const ticker = slot.ticker(token.symbol || token.mint.slice(0, 6));
  const what = moved
    ? say('READ_TOKEN_MOVE', 'read_what', { ticker, from_state: slot.text(moved.from), state: slot.text(moved.to), moved_at: slot.time(moved.at) }, seed)
    : say('READ_TOKEN_STATE', 'read_what', { ticker, state: slot.text(token.state), as_of: slot.time(asOf) }, seed);
  const zombie = token.state === 'Zombie';
  const hits = zombie ? strongestHits(token.signals) : [];
  const fired = token.signals.filter((signal) => signal.hit).length;

  const reserve = token.metrics.reserveUsd;
  // The reference position is the same on every screen; Token Autopsy adds the top holder on top of it.
  const probe = referencePosition(reserve, seed);
  const probeShare = probe.share;
  const share = exit ? exit.shareOfReserve : probeShare;
  const level = exit ? exit.level : probe.level;
  const position = exit
    ? exit.text || exit.headline || null
    : probe.text;

  const glossary = stateGlossary(seed);
  return {
    what: what ?? '',
    why: hits.length ? hits.slice(0, 3).map((hit) => hit.evidence) : [token.reason || token.why].filter(Boolean),
    pairs: (moved?.changes ?? []).filter((pair) => pair.before !== pair.after),
    position,
    positionKind: exitKind(level),
    plain: { state: token.state, ...glossary[token.state] },
    tags: {
      what: moved ? tag('READ_TAG_MOVE', { from_state: slot.text(moved.from), state: slot.text(moved.to) }, seed) : tag('READ_TAG_STATE', { state: slot.text(token.state) }, seed),
      why: token.state === 'Unknown' ? glossary.Unknown.tag
        : zombie ? tag('READ_TAG_SIGNALS', { ...constants, score: slot.count(token.score) }, seed) : tag('READ_TAG_RULE', { rule: slot.text(glossary[token.state].tag) }, seed),
      position: level === 'Unknown' ? tag('COV_TAG_EXIT', {}, seed)
        : exit ? tag('READ_TAG_EXIT', { level: slot.text(level) }, seed) : tag('READ_TAG_PROBE', { level: slot.text(level), probe_usd: slot.usd(probe.usd) }, seed),
    },
    notices: notices(zombie || token.score >= m.zombieScore, level !== 'Unknown', seed),
    visual: {
      move: { from: moved?.from ?? null, to: moved?.to ?? token.state, at: moved?.at ?? null, token: { mint: token.mint, symbol: token.symbol, image: token.image } },
      signals: {
        fired, total: m.signalCount, needed: m.zombieScore,
        items: token.signals.map((signal) => ({ key: signal.key, label: signal.label, hit: signal.hit })),
      },
      exit: { share, level, high: m.exit.high, medium: m.exit.medium, basis: exit ? 'holder' : 'probe',
        probe: { usd: probe.usd, share: probe.share, level: probe.level } },
    },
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
export function marketRead(rows: TokenRow[], moves: Transition[], counted: { mint: string; to: State }[], what: string, seed: string): LifecycleRead {
  const zombies = rows.filter((row) => row.state === 'Zombie');
  const counts = new Map<string, { key: TokenRow['signals'][number]['key']; label: string; n: number }>();
  for (const row of zombies) for (const signal of row.signals) {
    if (!signal.hit) continue;
    const entry = counts.get(signal.key) ?? { key: signal.key, label: signal.label, n: 0 };
    entry.n += 1;
    counts.set(signal.key, entry);
  }
  const top = [...counts.values()].sort((a, b) => b.n - a.n)[0] ?? null;
  const signalLine = top ? say('READ_MKT_SIGNAL', 'read_why', { zombies: slot.count(zombies.length), signal: slot.text(top.label.toLowerCase()), n: slot.count(top.n) }, seed) : null;
  // Latest move per token (moves arrive newest first), into Zombie first, then the largest 24h volume.
  const latest = moves.filter((move, index) => moves.findIndex((other) => other.mint === move.mint) === index);
  const ranked = [...latest].sort((a, b) => Number(b.to === 'Zombie') - Number(a.to === 'Zombie') || (b.volume24h ?? 0) - (a.volume24h ?? 0));
  const moveLines = ranked.slice(0, 2).map((move) => say('READ_MOVE_LINE', 'read_why', {
    ticker: slot.ticker(move.symbol), from_state: slot.text(move.from), state: slot.text(move.to), reason: slot.text(move.reason),
  }, seed));

  const reserves = zombies.map((row) => row.metrics.reserveUsd).filter((value): value is number => value != null && value > 0);
  const levels = reserves.map((reserve) => probeExit(reserve).level);
  const thin = levels.filter((level) => level !== 'High').length;
  const poolSlots: Slots = {
    ...constants, probe_usd: slot.usd(m.positionProbeUsd), zombies: slot.count(reserves.length),
    n_thin: slot.count(thin), n_low: slot.count(levels.filter((level) => level === 'Low').length), median_reserve: slot.usd(median(reserves)),
  };
  const position = reserves.length ? say('READ_MKT_POSITION', 'read_position', poolSlots, seed) : say('COV_READ_POSITION', 'read_position', {}, seed);
  // Counts come from the caller's latest classified move per token, the same as the brief in `what`.
  const into = states.filter((state) => state !== 'Unknown').map((state) => ({ state, count: counted.filter((move) => move.to === state).length }));
  const visual: ReadVisual = {
    moves: {
      tokens: ranked.slice(0, 8).map((move) => ({ mint: move.mint, symbol: move.symbol, image: move.image, from: move.from, to: move.to })),
      into,
    },
    ...(top ? { topSignal: { key: top.key, label: top.label, count: top.n, of: zombies.length } } : {}),
    pools: { probeUsd: m.positionProbeUsd, levels },
  };
  return {
    what,
    why: [signalLine, ...moveLines].filter((line): line is string => !!line),
    pairs: [],
    position,
    positionKind: reserves.length ? 'risk' : 'caveat',
    plain: zombies.length ? plainOf('Zombie', seed) : null,
    tags: {
      what: tag('READ_TAG_MOVES', { moved: slot.count(counted.length), zombie_in: slot.count(into.find((item) => item.state === 'Zombie')?.count ?? 0) }, seed),
      why: top ? tag('READ_TAG_TOP_SIGNAL', { signal: slot.text(top.label), n: slot.count(top.n), zombies: slot.count(zombies.length) }, seed) : null,
      position: reserves.length ? tag('READ_TAG_POOLS', poolSlots, seed) : null,
    },
    notices: notices(zombies.length > 0, reserves.length > 0, seed),
    visual,
  };
}
