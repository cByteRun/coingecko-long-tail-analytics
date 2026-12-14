import { methodology as m } from '../../shared/methodology.ts';
import type {
  AnswerProof, AnswerTone, AutopsyAnswer, BasisVerdict, ExitLevel, GoldenHistory, HoldVerdict, Metrics, MoveQuestions, PoolActivity,
  Signal, State, StateDurability, StateMargins, StructureRead,
} from '../../shared/types.ts';
import { constants } from '../copy/narratives.ts';
import { join, say, slot, type Slots } from '../copy/render.ts';
import type { MoveTally } from './confirm.ts';

/**
 * Answer cards, docs/METHODOLOGY.md#answer-cards. Token Autopsy's findings joined by fixed rules into two answers every
 * token gets: does the state hold and what would change it (Hold), and what the state is made of (Basis). Each verdict is
 * the first rule that applies, read from blocks the page already shows; the cards add no new measure of the market.
 */
export interface AnswerInput {
  ticker: string;
  state: State;
  code: string;
  reason: string;
  metrics: Metrics;
  /** Stored signals and score, which decided the state; `sampleScore` recounts them on the trade sample read now. */
  signals: Signal[];
  score: number;
  sampleScore: number | null;
  durability: StateDurability;
  /** Tally of the focus move's type over stored history, for Reviving which by rule rarely reads twice. */
  baseTally: (MoveTally & { since: string | null }) | null;
  margins: StateMargins;
  questions: MoveQuestions | null;
  pools: PoolActivity;
  structure: StructureRead;
  golden: GoldenHistory;
  exit: { level: ExitLevel; share: number | null; before: ExitLevel | null; probe: ExitLevel | null };
  /** Main pool reserve at the reading before the move in focus, or the first recorded one. */
  reserveBefore: number | null;
  seed: string;
}

const holdTone: Record<HoldVerdict, AnswerTone> = {
  'Not readable': 'none', 'Too early': 'watch', Flipping: 'watch', 'At the edge': 'watch', Settled: 'firm', Holding: 'neutral',
};
const basisTone: Record<BasisVerdict, AnswerTone> = {
  'Not readable': 'none', 'Pool emptied': 'weak', 'No trading': 'weak', 'Same wallets churn': 'weak', 'Moved or faded': 'watch', 'Few wallets': 'watch', Broad: 'firm', Mixed: 'neutral',
};
/** Words the headline uses for each verdict. */
const holdPhrase: Record<HoldVerdict, string> = {
  'Not readable': 'not readable', 'Too early': 'too early to read', Flipping: 'flipping between states', 'At the edge': 'at the edge of a rule', Settled: 'settled', Holding: 'holding',
};
const basisPhrase: Record<BasisVerdict, string> = {
  'Not readable': 'too few trades to read', 'Pool emptied': 'an emptied pool', 'No trading': 'a pool without trades', 'Same wallets churn': 'the same wallets churning', 'Moved or faded': 'trading that moved or faded between pools',
  'Few wallets': 'trading by few wallets', Broad: 'broad trading', Mixed: 'mixed trading',
};

/** A reserve under one cent is printed in full so it never reads as $0, as in the state reasons. */
const reserveSlot = (reserve: number | null) => (reserve != null && reserve > 0 && reserve < 0.01 ? slot.text(`$${reserve.toPrecision(3)}`) : slot.usd(reserve));

/** A rule label as Margins prints it, cut to the measure and lowered for the middle of a sentence. */
const ruleName = (label: string) => label.replace(/,.*$/, '').replace(/^([A-Z])(?=[a-z])/, (letter) => letter.toLowerCase());

/** The trade sample window that describes trading now: the side after the move, else the one window. */
export function sampleNow(structure: StructureRead) {
  const windows = structure.sample.windows;
  return windows.find((window) => window.label === 'After move') ?? windows.find((window) => window.label === 'Sample') ?? null;
}

export function holdVerdict(input: AnswerInput): { verdict: HoldVerdict; code: string } {
  const { state, durability, margins, score, sampleScore } = input;
  if (state === 'Unknown') return { verdict: 'Not readable', code: 'HOLD_UNREADABLE' };
  if (durability.level === 'Unknown') return { verdict: 'Too early', code: 'HOLD_NO_HISTORY' };
  if (durability.level === 'New') return { verdict: 'Too early', code: 'HOLD_EARLY' };
  if (durability.level === 'Unsettled') return { verdict: 'Flipping', code: 'HOLD_FLIPPING' };
  const edge = edgeCode(state, margins, score, sampleScore);
  if (edge) return { verdict: 'At the edge', code: edge };
  if (durability.level === 'Settled') return { verdict: 'Settled', code: 'HOLD_SETTLED' };
  return { verdict: 'Holding', code: 'HOLD_HOLDING' };
}

/** At the edge: the nearest rule has less than `answer.edgeRoom` of its cutoff left, or one Zombie signal decides. */
function edgeCode(state: State, margins: StateMargins, score: number, sampleScore: number | null): string | null {
  if (state === 'Zombie') return score === m.zombieScore && sampleScore != null && sampleScore < m.zombieScore ? 'HOLD_EDGE_SAMPLE' : null;
  const nearest = margins.rows.find((row) => row.nearest);
  if (nearest && nearest.room != null) {
    // Declining by reserve rests past its cutoff until the reserve recovers: no edge. Its recovery rate has negative room
    // while below the rate needed to leave, so the edge is a small shortfall.
    if (state === 'Declining') {
      if (nearest.key === 'recover' && nearest.room <= 0 && nearest.room > -m.answer.edgeRoom) return 'HOLD_EDGE_RULE';
    } else if ((state === 'Alive' || state === 'Golden') && nearest.past) {
      return 'HOLD_EDGE_PAST';
    } else if (!nearest.past && nearest.room < m.answer.edgeRoom) {
      return 'HOLD_EDGE_RULE';
    }
  }
  if ((state === 'Golden' || state === 'Alive' || state === 'Declining' || state === 'Reviving') && score === m.zombieScore - 1) return 'HOLD_EDGE_ZOMBIE_ONE';
  return null;
}

export function basisVerdict(input: AnswerInput): { verdict: BasisVerdict; code: string } {
  const { state, code, metrics, score, questions, pools, structure, golden } = input;
  const removed = questions?.rows.find((row) => row.key === 'reserve')?.code === 'ASK_RES_REMOVED';
  if (removed) return { verdict: 'Pool emptied', code: 'BASIS_EMPTIED_EVENT' };
  if (code === 'STATE_UNKNOWN_THIN_RESERVE') return { verdict: 'Pool emptied', code: 'BASIS_EMPTIED_THIN' };
  if (state === 'Dormant' || metrics.trades.h24 === 0) return { verdict: 'No trading', code: 'BASIS_SILENT' };
  if (state === 'Unknown') return { verdict: 'Not readable', code: 'BASIS_UNREADABLE' };
  if (score >= m.zombieScore) return { verdict: 'Same wallets churn', code: 'BASIS_CIRCULAR' };
  if (pools.verdict === 'moved_out') return { verdict: 'Moved or faded', code: 'BASIS_MOVED_OUT' };
  if (pools.verdict === 'moved_in') return { verdict: 'Moved or faded', code: 'BASIS_MOVED_IN' };
  if (pools.verdict === 'faded') return { verdict: 'Moved or faded', code: 'BASIS_FADED' };
  const now = sampleNow(structure);
  if (now && now.trades >= m.structure.compareMinTrades && now.top5Share != null && now.top5Share >= m.signals.concentration) {
    return { verdict: 'Few wallets', code: 'BASIS_NARROW' };
  }
  if (golden.golden.now === 'pass') return { verdict: 'Broad', code: 'BASIS_BROAD' };
  return { verdict: 'Mixed', code: 'BASIS_MIXED' };
}

/** The reading that would change the Hold verdict. */
function changeLine(input: AnswerInput, seed: string): string | null {
  const { state, code, metrics, margins, signals } = input;
  const nearest = margins.rows.find((row) => row.nearest);
  const rule = nearest && { rule: slot.text(ruleName(nearest.label)), value: slot.text(nearest.value), cutoff: slot.text(nearest.cutoff) };
  if (state === 'Unknown') {
    if (code === 'STATE_UNKNOWN_THIN_RESERVE') return say('CHANGE_THIN', 'autopsy_answer', constants, seed);
    if (code === 'STATE_UNKNOWN_FEW_TRADES') return say('CHANGE_FEW', 'autopsy_answer', { ...constants, trades_24h: slot.count(metrics.trades.h24) }, seed);
    return say('CHANGE_NO_DATA', 'autopsy_answer', {}, seed);
  }
  if (state === 'Dormant') return say('CHANGE_DORMANT', 'autopsy_answer', {}, seed);
  if (state === 'Zombie') {
    const strongest = signals.filter((signal) => signal.hit && signal.value != null && signal.threshold > 0)
      .sort((a, b) => b.value! / b.threshold - a.value! / a.threshold)[0];
    return say('CHANGE_ZOMBIE', 'autopsy_answer', {
      ...constants, signal: slot.text(strongest?.label.toLowerCase()), ratio: slot.x(strongest ? strongest.value! / strongest.threshold : null),
    }, seed);
  }
  if (!nearest || !rule) return null;
  if (state === 'Declining') {
    if (nearest.key === 'drop') return say('CHANGE_RESERVE', 'autopsy_answer', { ...rule, reserve_window: slot.count(m.reserveWindowHours) }, seed);
    return nearest.room != null && nearest.room <= 0 ? say('CHANGE_RECOVER', 'autopsy_answer', rule, seed) : null;
  }
  if (nearest.key === 'zombie') return say('CHANGE_TO_ZOMBIE', 'autopsy_answer', { ...constants, score: slot.count(input.score) }, seed);
  return say(nearest.past ? 'CHANGE_PAST' : 'CHANGE_RULE', 'autopsy_answer', rule, seed);
}

/** Counted frequencies for the move in focus; never a chance. Withheld below `confirmMin` moves read again. */
function oftenLines(input: AnswerInput, seed: string): string[] {
  const { durability, baseTally, state } = input;
  const move = durability.move;
  if (!move || !durability.base) return [];
  const slots: Slots = {
    from_state: slot.text(move.from), to_state: slot.text(move.to), since: slot.time(durability.base.since),
    read: slot.count(durability.base.read), held: slot.count(durability.base.held), confirm_min: slot.count(m.confirmMin),
  };
  if (durability.base.read < m.confirmMin) return [say('COV_OFTEN_THIN', 'autopsy_answer', slots, seed)].filter((line): line is string => !!line);
  if (move.to === 'Reviving' && state === 'Reviving' && baseTally) {
    return [say('OFTEN_REVIVING', 'autopsy_answer', { ...slots, onward: slot.count(baseTally.onward), reverted: slot.count(baseTally.reverted) }, seed)]
      .filter((line): line is string => !!line);
  }
  return [say('OFTEN_BASE', 'autopsy_answer', slots, seed)].filter((line): line is string => !!line);
}

function holdText(input: AnswerInput, code: string, seed: string): string {
  const { state, durability, margins, score, sampleScore, reason } = input;
  const nearest = margins.rows.find((row) => row.nearest);
  const move = durability.move;
  const slots: Slots = {
    ...constants, state: slot.text(state), reason: slot.text(reason), score: slot.count(score), sample_score: slot.count(sampleScore),
    at: slot.time(durability.since), snapshots: slot.count(durability.snapshots), hours: slot.num(durability.hours),
    settled_snapshots: slot.count(m.durability.settledSnapshots), settled_hours: slot.count(m.durability.settledHours),
    moves: slot.count(durability.recentMoves), churn_hours: slot.count(m.durability.churnHours),
    rule: slot.text(nearest && ruleName(nearest.label)), value: slot.text(nearest?.value), cutoff: slot.text(nearest?.cutoff),
    ...(code === 'HOLD_EARLY' && move && move.to === state ? { from_state: slot.text(move.from), to_state: slot.text(move.to) } : {}),
  };
  if (code === 'HOLD_EARLY' && move && move.to === state) slots.at = slot.time(move.at);
  else if (code === 'HOLD_EARLY') slots.at = null;
  return say(code, 'autopsy_answer', slots, seed) ?? '';
}

function basisText(input: AnswerInput, code: string, seed: string): string {
  const { metrics, signals, score, pools, structure, golden, reserveBefore } = input;
  const now = sampleNow(structure);
  const main = pools.pools.find((pool) => pool.main);
  const change = pools.window.totalBefore ? (pools.window.totalAfter ?? 0) / pools.window.totalBefore - 1 : null;
  const fired = signals.filter((signal) => signal.hit && signal.value != null && signal.threshold > 0)
    .sort((a, b) => b.value! / b.threshold - a.value! / a.threshold).slice(0, 3);
  const slots: Slots = {
    ...constants, reserve_usd: reserveSlot(metrics.reserveUsd), trades_24h: slot.count(metrics.trades.h24), score: slot.count(score),
    before: code === 'BASIS_EMPTIED_EVENT' ? reserveSlot(reserveBefore) : slot.pct(main?.shareBefore), after: slot.pct(main?.shareAfter),
    pools: slot.count(pools.pools.length), change: slot.change(change), hours: slot.count(pools.window.hours),
    share: slot.pct(now && now.trades >= m.structure.compareMinTrades ? now.top5Share : null), n: slot.count(now?.trades),
    passed: slot.count(golden.golden.of ? golden.golden.passed : null), of: slot.count(golden.golden.of || null), conditions: slot.count(golden.checks.length),
    evidence: slot.text(fired.map((signal) => signal.evidence).filter(Boolean).join('; ')),
  };
  return say(code, 'autopsy_answer', slots, seed) ?? '';
}

function positionLine(input: AnswerInput, seed: string): string | null {
  const { exit } = input;
  if (!exit.probe || exit.probe === 'Unknown') return null;
  return say('POSITION_LINE', 'autopsy_answer', {
    probe_usd: slot.usd(m.positionProbeUsd), probe: slot.text(exit.probe),
    holder: slot.text(exit.level !== 'Unknown' ? exit.level : null), share: slot.pct(exit.level !== 'Unknown' ? exit.share : null),
    before: slot.text(exit.before && exit.before !== exit.level ? exit.before : null),
  }, seed);
}

const holdProof: Record<string, AnswerProof[]> = {
  durability: [{ label: 'State Durability', anchor: 'state-durability' }],
  margins: [{ label: 'Distance to the next state', anchor: 'margins' }],
  signals: [{ label: 'Signals', anchor: 'trading-structure' }],
};
const basisProof: Record<BasisVerdict, AnswerProof[]> = {
  'Not readable': [{ label: 'Lifecycle story', anchor: 'status-timeline' }],
  'Pool emptied': [{ label: 'Reserve and removals', anchor: 'move-questions' }, { label: 'Exit Capacity', anchor: 'exit-capacity' }],
  'No trading': [{ label: 'Lifecycle story', anchor: 'status-timeline' }, { label: 'Exit Capacity', anchor: 'exit-capacity' }],
  'Same wallets churn': [{ label: 'Trading structure', anchor: 'trading-structure' }, { label: 'Exit Capacity', anchor: 'exit-capacity' }],
  'Moved or faded': [{ label: 'Pool migration', anchor: 'pool-migration' }, { label: 'Exit Capacity', anchor: 'exit-capacity' }],
  'Few wallets': [{ label: 'Trading structure', anchor: 'trading-structure' }, { label: 'Exit Capacity', anchor: 'exit-capacity' }],
  Broad: [{ label: 'Golden checks', anchor: 'watch-grade' }, { label: 'Exit Capacity', anchor: 'exit-capacity' }],
  Mixed: [{ label: 'Trading structure', anchor: 'trading-structure' }, { label: 'Exit Capacity', anchor: 'exit-capacity' }],
};

export function answerCards(input: AnswerInput): AutopsyAnswer {
  const seed = `${input.seed}|answer`;
  const hold = holdVerdict(input);
  const basis = basisVerdict(input);
  const nearest = input.margins.rows.find((row) => row.nearest);
  const now = sampleNow(input.structure);
  const change = changeLine(input, `${seed}|change`);
  const headline = say('ANSWER_HEADLINE', 'autopsy_answer', {
    ticker: slot.ticker(input.ticker), state: slot.text(input.state), hold: slot.text(holdPhrase[hold.verdict]), basis: slot.text(basisPhrase[basis.verdict]),
  }, seed) ?? '';
  const holdLinks = input.state === 'Zombie' ? [...holdProof.durability, ...holdProof.signals]
    : nearest ? [...holdProof.durability, ...holdProof.margins] : holdProof.durability;
  return {
    headline,
    hold: {
      verdict: hold.verdict, code: hold.code, tone: holdTone[hold.verdict],
      text: holdText(input, hold.code, `${seed}|hold`),
      change,
      often: oftenLines(input, `${seed}|often`),
      gauge: nearest ? { label: nearest.label, value: nearest.value, cutoff: nearest.cutoff, room: nearest.room, past: nearest.past } : null,
      run: input.durability.level === 'Unknown' ? null : { snapshots: input.durability.snapshots, taken: input.durability.taken, hours: input.durability.hours },
      proof: holdLinks,
    },
    basis: {
      verdict: basis.verdict, code: basis.code, tone: basisTone[basis.verdict],
      text: basisText(input, basis.code, `${seed}|basis`),
      position: positionLine(input, `${seed}|position`),
      volume: now ? { trades: now.trades, top5Share: now.top5Share, twoSidedShare: now.twoSidedShare } : null,
      proof: basisProof[basis.verdict],
    },
  };
}

/** The headline and the line that would change it, for share cards and X drafts. */
export const answerLine = (answer: AutopsyAnswer) => join([answer.headline, answer.hold.change]);
