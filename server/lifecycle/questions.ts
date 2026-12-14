import { solscanTx } from '../../shared/links.ts';
import { methodology as m } from '../../shared/methodology.ts';
import type { LiquidityEvent, Metrics, MoveQuestion, MoveQuestionKey, MoveQuestions, PoolActivity, State, StateDurability, StructureRead } from '../../shared/types.ts';
import { say, slot, type Slots } from '../copy/render.ts';
import { templates } from '../copy/templates.ts';

/**
 * Questions to the move, docs/METHODOLOGY.md#questions-to-the-move. The classifier says which rule recorded the move;
 * these answers say what changed in the token's market around it and how well it was observed:
 *
 * 1. activity: did trading fade, or move to another pool? (Pool Migration, hourly volume of up to `pools.compare` pools)
 * 2. participants: fewer traders, or the same traders trading less? (two stored windows of `questions.windowHours`)
 * 3. reserve: did the reserve change, and did CoinGecko return a liquidity removal for it?
 * 4. next: what the next reading showed, or when it is due and which rule metric to watch.
 *
 * Nothing here moves a state. A withdrawal is named only with a CoinGecko liquidity removal event.
 */

const hour = 3600000;
/** CoinGecko returns at most this many liquidity events per pool; older ones are not seen. */
export const liquidityEventsRead = 12;

export interface Reading { at: string; metrics: Metrics }

export interface QuestionInput {
  /** The move in focus; without one no question is asked. */
  moveAt: string | null;
  /** Stored observations of the token up to the snapshot viewed, oldest first; the last is the snapshot itself. */
  readings: Reading[];
  pools: PoolActivity;
  sample: StructureRead['sample'];
  pool?: StructureRead['pool'];
  liquidity: { events: LiquidityEvent[]; read: boolean };
  durability: StateDurability;
  revisit: { text: string[] } | null;
  state: State;
  /** A stored snapshot other than the newest: a move pending there may have been read since. */
  archived?: boolean;
  seed: string;
}

const change = (from: number | null | undefined, to: number | null | undefined) => (from != null && to != null && from > 0 ? to / from - 1 : null);
const shortPool = (row: { dex: string; pool: string }) => `${row.dex} ${row.pool.slice(0, 4)}…${row.pool.slice(-4)}`;

export function moveQuestions(input: QuestionInput): MoveQuestions | null {
  if (!input.moveAt) return null;
  const seed = `${input.seed}|ask`;
  const line = (code: string, slots: Slots = {}) => say(code, 'autopsy_questions', slots, seed);
  const answer = (code: string) => (templates.some((entry) => entry.code === `ASK_ANS_${code}`) ? line(`ASK_ANS_${code}`) : null) ?? line('ASK_ANS_NONE')!;
  const lines = (...parts: (string | null)[]) => parts.filter((part): part is string => !!part);
  const rows: MoveQuestion[] = [];
  const briefs: Partial<Record<MoveQuestionKey, { rank: number; text: string | null }>> = {};

  // 1. Activity: the Pool Migration verdict, restated as the answer to "faded or moved?".
  {
    const p = input.pools;
    const main = p.pools.find((row) => row.main);
    const slots: Slots = {
      hours: slot.count(p.window.hours), pools: slot.count(p.pools.length), change: slot.change(p.totalChange), main_change: slot.change(p.mainChange),
      main_before: slot.pct(main?.shareBefore), main_after: slot.pct(main?.shareAfter),
      list: slot.text(p.pools.map(shortPool).join(', ')),
    };
    const compared = p.verdict === 'moved_out' || p.verdict === 'moved_in' || p.verdict === 'faded' || p.verdict === 'held';
    const fellOverall = p.totalChange != null && p.totalChange <= -m.pools.fadeMin;
    const code = p.window.archived || !compared && p.verdict !== 'single' ? null
      : { moved_out: fellOverall ? 'ACT_OUT_FELL' : 'ACT_OUT', moved_in: 'ACT_IN', faded: 'ACT_FADED', held: 'ACT_HELD', single: 'ACT_SINGLE' }[p.verdict as 'moved_out'];
    const text = code
      ? lines(
        line(p.verdict === 'single' ? 'ASK_ACT_SINGLE' : 'ASK_ACT', slots),
        p.verdict === 'single' ? null : line({ moved_out: 'ASK_ACT_OUT', moved_in: 'ASK_ACT_IN', faded: 'ASK_ACT_FADED', held: 'ASK_ACT_HELD' }[p.verdict as 'held'], slots),
        p.pools.length > 1 ? line('ASK_ACT_POOLS', slots) : null)
      : p.text.slice(0, 1);
    rows.push({
      key: 'activity', code: code ? `ASK_${code}` : `COV_ASK_ACT_${p.window.archived ? 'ARCHIVED' : p.verdict.toUpperCase()}`,
      answer: answer(code ?? `ACT_${p.window.archived ? 'ARCHIVED' : p.verdict.toUpperCase()}`), kind: code ? 'finding' : 'caveat', text,
      evidence: 'pools', anchor: 'pool-migration', links: [],
    });
    const briefCode = { moved_out: 'ASK_BRIEF_ACT_OUT', moved_in: 'ASK_BRIEF_ACT_IN', faded: 'ASK_BRIEF_ACT_FADED' }[p.verdict as 'faded'];
    if (code && briefCode) briefs.activity = { rank: 2, text: line(briefCode, slots) };
  }

  // 2. Participants: two stored windows of `windowHours` that do not overlap. When the move is at least a window old, the
  // window to the newest reading (all after the move) against the window to the move; before that, the window to the move
  // against the one before it.
  {
    const window = m.questions.windowHours * hour;
    const tolerance = m.questions.toleranceMinutes * 60000;
    const moveT = Date.parse(input.moveAt);
    const timed = input.readings.map((reading) => ({ ...reading, t: Date.parse(reading.at) })).sort((a, b) => a.t - b.t);
    const now = timed.at(-1);
    const atMove = timed.find((reading) => reading.t >= moveT) ?? null;
    const later = now && now.t - moveT >= window - tolerance ? now : atMove;
    // The earlier window ends at the move at the latest, so one window is before the move and they never share hours.
    const earlier = later ? [...timed].reverse().find((reading) => reading.t <= Math.min(later.t - window + tolerance, moveT)) ?? null : null;
    const w = (reading: typeof later) => reading?.metrics.wallets.h6 ?? null;
    const n = (reading: typeof later) => reading?.metrics.trades.h6 ?? null;
    const wA = w(earlier), wB = w(later), nA = n(earlier), nB = n(later);
    // CoinGecko gives trader and trade counts for 6h windows: `questions.windowHours` names that window, it does not choose it.
    const usable = !!earlier && !!later && wA != null && wB != null && nA != null && nB != null && wA > 0 && wB > 0;
    const sample = input.sample.sides && !input.sample.comparable && input.sample.sides.before + input.sample.sides.after > 0
      ? line('COV_ASK_PART_SAMPLE', { n_before: slot.count(input.sample.sides.before), n_after: slot.count(input.sample.sides.after), min: slot.count(m.structure.compareMinTrades) })
      : null;
    if (usable) {
      const tpwA = nA! / wA!, tpwB = nB! / wB!;
      const dw = change(wA, wB)!, dt = change(tpwA, tpwB)!;
      const c = m.structure.changeMin;
      const code = dw <= -c && dt <= -c ? 'PART_BOTH' : dw <= -c ? 'PART_FEWER' : dt <= -c ? 'PART_QUIETER'
        : dw >= c ? 'PART_MORE' : dt >= c ? 'PART_BUSIER' : 'PART_STEADY';
      const slots: Slots = {
        window_hours: slot.count(m.questions.windowHours), a_at: slot.time(earlier!.at), b_at: slot.time(later!.at),
        w_a: slot.count(wA), w_b: slot.count(wB), w_change: slot.change(dw),
        tpw_a: slot.num(tpwA), tpw_b: slot.num(tpwB), tpw_change: slot.change(dt), change_min: slot.pct(c),
      };
      rows.push({
        key: 'participants', code: `ASK_${code}`, answer: answer(code), kind: 'finding',
        text: lines(line('ASK_PART', slots), line(`ASK_${code}`, slots), sample),
        evidence: 'state', anchor: 'trading-structure', links: [],
      });
      if (code !== 'PART_STEADY') briefs.participants = { rank: 3, text: line('ASK_BRIEF_PART', slots) };
    } else {
      rows.push({
        key: 'participants', code: 'COV_ASK_PART_MISSING', answer: answer('PART_MISSING'), kind: 'caveat',
        text: lines(line('COV_ASK_PART_MISSING', { window_hours: slot.count(m.questions.windowHours) }), sample),
        evidence: 'state', anchor: 'trading-structure', links: [],
      });
    }
  }

  // 3. Reserve: the reading before the move against the newest, and against the highest reading of the classifier's reserve
  // window before the move, so a fall the rule read before the move is not answered as "held". CoinGecko liquidity events
  // in the span decide whether a withdrawal is named.
  {
    const moveT = Date.parse(input.moveAt);
    const before = [...input.readings].reverse().find((reading) => Date.parse(reading.at) < moveT && reading.metrics.reserveUsd != null) ?? null;
    const now = input.readings.at(-1) ?? null;
    const rA = before?.metrics.reserveUsd ?? null, rB = now?.metrics.reserveUsd ?? null;
    const delta = change(rA, rB);
    const high = input.readings.filter((reading) => {
      const t = Date.parse(reading.at);
      return t <= moveT && t >= moveT - m.reserveWindowHours * hour && reading.metrics.reserveUsd != null;
    }).sort((a, b) => b.metrics.reserveUsd! - a.metrics.reserveUsd!)[0] ?? null;
    const highDelta = change(high?.metrics.reserveUsd, rB);
    const poolLine = input.pool?.changed ? line('COV_ASK_RES_POOL') : null;
    if (delta == null || !before || !now) {
      rows.push({ key: 'reserve', code: 'COV_ASK_RES_MISSING', answer: answer('RES_MISSING'), kind: 'caveat', text: lines(line('COV_ASK_RES_MISSING')), evidence: 'reserve', anchor: 'status-timeline', links: [] });
    } else {
      const c = m.structure.changeMin;
      const fellRecent = delta <= -c;
      const fellEarlier = !fellRecent && highDelta != null && highDelta <= -c;
      const from = Date.parse((fellEarlier ? high! : before).at), to = Date.parse(now.at) + hour;
      const reported = input.liquidity.events.filter((event) => event.source === 'coingecko' && Date.parse(event.at) >= from && Date.parse(event.at) <= to);
      const removals = reported.filter((event) => event.kind === 'remove');
      const adds = reported.filter((event) => event.kind === 'add');
      // The events cover the span only when CoinGecko answered and its list reaches back to the start of the span.
      const coingecko = input.liquidity.events.filter((event) => event.source === 'coingecko');
      const covered = input.liquidity.read && (coingecko.length < liquidityEventsRead || coingecko.some((event) => Date.parse(event.at) <= from));
      const code = fellRecent || fellEarlier
        ? (removals.length ? 'RES_REMOVED' : !covered ? 'RES_FELL_UNREAD' : fellRecent ? 'RES_FELL' : 'RES_FELL_EARLIER')
        : delta >= c ? 'RES_ROSE' : 'RES_HELD';
      const sum = (events: LiquidityEvent[]) => events.reduce((total, event) => total + Math.abs(event.usd), 0);
      const slots: Slots = {
        r_a: slot.usd(rA), r_b: slot.usd(rB), a_at: slot.time(before.at), b_at: slot.time(now.at), change: slot.change(delta), fall: slot.change(fellEarlier ? highDelta : delta),
        high: slot.usd(high?.metrics.reserveUsd), high_at: slot.time(high?.at), high_change: slot.change(highDelta), reserve_window: slot.count(m.reserveWindowHours),
        n: slot.count(code === 'RES_ROSE' ? adds.length || null : removals.length), removed: slot.usd(sum(removals)), added: slot.usd(sum(adds)), change_min: slot.pct(c),
      };
      const largest = [...removals].sort((a, b) => Math.abs(b.usd) - Math.abs(a.usd))[0];
      rows.push({
        key: 'reserve', code: `ASK_${code}`, answer: answer(code), kind: 'finding',
        text: lines(poolLine, line('ASK_RES', slots),
          fellEarlier || (high && highDelta != null && highDelta <= -c) ? line('ASK_RES_HIGH', slots) : null,
          code === 'RES_ROSE' && !adds.length ? null : line(`ASK_${code}`, slots)),
        evidence: 'reserve', anchor: 'status-timeline',
        links: code === 'RES_REMOVED' && solscanTx(largest?.tx) ? [{ label: 'Liquidity removal on Solscan', url: solscanTx(largest!.tx)! }] : [],
      });
      if (code === 'RES_REMOVED') briefs.reserve = { rank: 1, text: line('ASK_BRIEF_RES_REMOVED', slots) };
      else if (code.startsWith('RES_FELL')) briefs.reserve = { rank: 4, text: line('ASK_BRIEF_RES_FELL', slots) };
    }
  }

  // 4. Next: the outcome at the next snapshot, else when it is due, with the rule metric nearest to changing the state.
  {
    const check = input.durability.move?.check ?? null;
    const code = !check ? null : check === 'pending' && input.archived ? 'NEXT_LATER' : `NEXT_${check.toUpperCase()}`;
    rows.push({
      key: 'next', code: code ? `ASK_${code}` : 'COV_ASK_NEXT', answer: code ? answer(code) : answer('NONE'), kind: code ? 'finding' : 'caveat',
      // The outcome itself is the answer; State Durability above prints its sentence, so only the next check is written here.
      text: lines(...(input.revisit?.text ?? [])),
      evidence: 'state', anchor: 'margins', links: [],
    });
  }

  const best = (Object.entries(briefs) as [MoveQuestionKey, { rank: number; text: string | null }][])
    .filter(([, brief]) => brief.text).sort((a, b) => a[1].rank - b[1].rank)[0];
  return { rows, lead: best ? { key: best[0], text: best[1].text! } : null };
}
