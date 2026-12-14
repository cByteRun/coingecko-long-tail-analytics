import { aliveStates, methodology as m } from '../../shared/methodology.ts';
import type { FlowLevel, FlowTrack, LiquidityFlow, MarkerKey, State, StateCode, TokenRow } from '../../shared/types.ts';
import { probeExit } from '../exit.ts';
import { say, slot } from '../copy/render.ts';
import { entryHolds } from './flow.ts';

/**
 * Liquidity Flow, docs/METHODOLOGY.md#liquidity-flow. Pure functions over two stored readings of the same main pool.
 * The reserve of a pool is the USD on both sides; a rise means USD entered the pool, by buying into it or by a liquidity
 * provider adding to it, and a fall means it left. On a constant-product pool (x·y = k) the reserve moves with √price for
 * swaps alone, so the rest is a change of depth (k): liquidity added or removed. No state rule reads any of this.
 */

type Reading = Pick<TokenRow, 'pool' | 'dex' | 'metrics'> & Partial<Pick<TokenRow, 'mint'>>;

const hour = 3600000;
const window = (hours: number | null) => (hours == null ? null : `${Math.round(hours)}h`);

/** Flow level of a reserve change: Inflow at `move` or more, Outflow at −`move` or less. */
export function flowLevel(change: number | null): FlowLevel {
  if (change == null || !Number.isFinite(change)) return 'Unknown';
  return change >= m.liquidityFlow.move ? 'Inflow' : change <= -m.liquidityFlow.move ? 'Outflow' : 'Steady';
}

/**
 * Split a reserve change on a constant-product pool into the price part (√ of the price ratio − 1) and the depth part.
 * Null on other pools or without both prices.
 */
export function splitChange(dex: string, change: number | null, priceBefore: number | null, priceNow: number | null) {
  if (change == null || !(priceBefore! > 0) || !(priceNow! > 0) || !(m.liquidityPools as readonly string[]).includes(dex)) return null;
  const price = Math.sqrt(priceNow! / priceBefore!) - 1;
  const depth = (1 + change) / (1 + price) - 1;
  return { price, depth };
}

/** Liquidity Flow of one token: `now` against `before`, read at `beforeAt`, for a snapshot at `asOf`. */
export function liquidityFlow(now: Reading, before: (Reading & { asOf: Date }) | null, asOf: Date, seed: string): LiquidityFlow {
  const { metrics } = now;
  // The pool a reading came from: stored with each observation from v0.11, else the token's current main pool.
  const samePool = before && (before.metrics.pool ?? before.pool) === (metrics.pool ?? now.pool);
  const reserveBefore = samePool ? before.metrics.reserveUsd : null;
  const reserveNow = metrics.reserveUsd;
  const change = reserveBefore && reserveBefore > 0 && reserveNow != null ? reserveNow / reserveBefore - 1 : null;
  const level = flowLevel(change);
  const hours = samePool ? (asOf.getTime() - before.asOf.getTime()) / hour : null;
  const split = level === 'Unknown' ? null : splitChange(now.dex, change, before?.metrics.priceUsd ?? null, metrics.priceUsd);
  const lp = split && split.depth >= m.liquidityFlow.lpMove ? 'added' : split && split.depth <= -m.liquidityFlow.lpMove ? 'removed' : null;
  const golden = metrics.golden;
  const entries = golden?.entries.length ? { held: golden.entries.filter(entryHolds).length, of: golden.entries.length } : null;
  const params = { window: slot.text(window(hours)), flow_move: slot.pct(m.liquidityFlow.move), flow_hours: slot.text(`${m.liquidityFlow.hours}h`) };
  const levelSlots = { ...params, change: slot.pct(change == null ? null : Math.abs(change)), before: slot.usd(reserveBefore), after: slot.usd(reserveNow) };
  const code = `LIQ_${level.toUpperCase()}`;
  const text = [
    say(code, 'liquidity_flow', level === 'Steady' ? { ...levelSlots, change: slot.change(change) } : levelSlots, seed),
    level === 'Unknown' ? null : lp ? say(`LIQ_LP_${lp.toUpperCase()}`, 'liquidity_flow', { depth: slot.pct(Math.abs(split!.depth)) }, seed)
      : split ? say('LIQ_SPLIT', 'liquidity_flow', { price: slot.change(split.price), depth: slot.change(split.depth) }, seed)
        : say('COV_LIQ_NO_SPLIT', 'liquidity_flow', {}, seed),
    say('LIQ_SIDES', 'liquidity_flow', { buyers: slot.count(metrics.buyers24h), sellers: slot.count(metrics.sellers24h) }, seed),
    entries ? say('LIQ_ENTRIES', 'liquidity_flow', { held: slot.count(entries.held), of: slot.count(entries.of) }, seed) : null,
  ].filter((line): line is string => !!line);
  return {
    level, from: samePool ? before.asOf.toISOString() : null, hours, reserveBefore, reserveNow, change,
    price: split?.price ?? null, depth: split?.depth ?? null, lp,
    buyers: metrics.buyers24h, sellers: metrics.sellers24h, entries,
    tag: say(code, 'liquidity_tag', { change: slot.change(change) }, seed) ?? level, text,
  };
}

/** Liquidity Flow of every row of a snapshot against an earlier snapshot's rows. */
export function flowsOf(rows: Reading[], before: { asOf: Date; rows: Reading[] } | null, asOf: Date) {
  const earlier = new Map((before?.rows ?? []).map((row) => [row.mint, row]));
  const seed = asOf.toISOString();
  return new Map(rows.map((row) => {
    const then = earlier.get(row.mint);
    return [row.mint!, liquidityFlow(row, then && before ? { ...then, asOf: before.asOf } : null, asOf, `${row.mint}|${seed}|liquidity`)];
  }));
}

/** An earlier snapshot is usable for a flow when it sits within `toleranceHours` of `hours` before the reading. */
export const flowWindowOk = (asOf: Date, before: Date) =>
  Math.abs((asOf.getTime() - before.getTime()) / hour - m.liquidityFlow.hours) <= m.liquidityFlow.toleranceHours;

const fadedStates = new Set<State>(['Declining', 'Zombie', 'Dormant']);

/** Markers of the track record, in display order. Labels are interface names of the markers, not findings. */
const markerList: { key: MarkerKey; group: FlowTrack['markers'][number]['group']; label: string }[] = [
  { key: 'golden', group: 'Golden', label: 'Golden' },
  { key: 'setup', group: 'Golden', label: 'Golden setup' },
  { key: 'inflow', group: 'Liquidity Flow', label: 'Inflow' },
  { key: 'steady', group: 'Liquidity Flow', label: 'Steady' },
  { key: 'outflow', group: 'Liquidity Flow', label: 'Outflow' },
  { key: 'lpRemoved', group: 'Liquidity Flow', label: 'LP removed' },
  { key: 'exitHigh', group: 'Exit Capacity', label: 'Exit High' },
  { key: 'exitMedium', group: 'Exit Capacity', label: 'Exit Medium' },
  { key: 'exitLow', group: 'Exit Capacity', label: 'Exit Low' },
];

/**
 * Track record of Liquidity Flow: tokens read at `then` in each flow level and their state at `outcome`. Active is
 * Golden, Alive, Reviving (Declining counts as faded here); a token missing or Unknown at the outcome is unread.
 */
export function flowTrack(then: { asOf: Date; rows: (Reading & { mint: string; state: State; code?: StateCode })[]; flows: Map<string, LiquidityFlow> },
  outcome: { asOf: Date; rows: { mint: string; state: State }[] }): FlowTrack {
  const later = new Map(outcome.rows.map((row) => [row.mint, row.state]));
  const levels = ['Inflow', 'Steady', 'Outflow'] as const;
  const rows = levels.map((level) => ({ level, n: 0, active: 0, faded: 0, unread: 0, to: {} as Partial<Record<State, number>> }));
  const markers = markerList.map((marker) => ({ ...marker, n: 0, active: 0, faded: 0, unread: 0 }));
  const count = (entry: { n: number; active: number; faded: number; unread: number; to?: Partial<Record<State, number>> }, state: State | undefined) => {
    entry.n++;
    if (!state || state === 'Unknown') { entry.unread++; return; }
    if (entry.to) entry.to[state] = (entry.to[state] ?? 0) + 1;
    if (fadedStates.has(state)) entry.faded++;
    else if (aliveStates.has(state)) entry.active++;
  };
  for (const row of then.rows) {
    if (row.state === 'Unknown' || row.state === 'Dormant') continue;
    const flow = then.flows.get(row.mint);
    const state = later.get(row.mint);
    const entry = rows.find((item) => item.level === flow?.level);
    if (entry) count(entry, state);
    const keys: MarkerKey[] = [];
    if (row.state === 'Golden') keys.push('golden');
    if (row.code === 'STATE_ALIVE_GOLDEN_SETUP') keys.push('setup');
    if (flow?.level === 'Inflow') keys.push('inflow');
    if (flow?.level === 'Steady') keys.push('steady');
    if (flow?.level === 'Outflow') keys.push('outflow');
    if (flow?.lp === 'removed') keys.push('lpRemoved');
    const exit = probeExit(row.metrics.reserveUsd).level;
    if (exit !== 'Unknown') keys.push(`exit${exit}` as MarkerKey);
    for (const key of keys) count(markers.find((marker) => marker.key === key)!, state);
  }
  const seed = outcome.asOf.toISOString();
  const read = (entry: typeof rows[number]) => entry.active + entry.faded;
  const steady = rows.find((entry) => entry.level === 'Steady')!;
  const text = rows.filter((entry) => entry.level !== 'Steady' && read(entry) > 0).map((entry) => say('LIQ_TRACK', 'liquidity_track', {
    level: slot.text(entry.level), at: slot.time(then.asOf), outcome: slot.time(outcome.asOf),
    faded: slot.count(entry.faded), read: slot.count(read(entry)),
  }, `${entry.level}|${seed}`)).filter((line): line is string => !!line);
  if (text.length && read(steady)) text.push(say('LIQ_TRACK_BASE', 'liquidity_track', { faded: slot.count(steady.faded), read: slot.count(read(steady)) }, seed)!);
  // The markers with the highest and lowest fade share, among markers with enough tokens read again.
  const ranked = markers.filter((marker) => marker.active + marker.faded >= m.segments.minRead)
    .sort((a, b) => b.faded / (b.active + b.faded) - a.faded / (a.active + a.faded));
  const markerLine = (code: string, marker: typeof markers[number] | undefined) => marker ? say(code, 'liquidity_track', {
    marker: slot.text(marker.label), faded: slot.count(marker.faded), read: slot.count(marker.active + marker.faded), outcome_hours: slot.count(m.liquidityFlow.outcomeHours),
  }, seed) : null;
  if (ranked.length >= 2) text.push(...[markerLine('LIQ_MARKER_HIGH', ranked[0]), markerLine('LIQ_MARKER_LOW', ranked.at(-1))].filter((line): line is string => !!line));
  return { at: then.asOf.toISOString(), outcomeAt: outcome.asOf.toISOString(), hours: (outcome.asOf.getTime() - then.asOf.getTime()) / hour, rows, markers, text: text.filter(Boolean) };
}
