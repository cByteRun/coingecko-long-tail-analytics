import { methodology as m } from '../../shared/methodology.ts';
import type { FlowLevel, FlowRow, FlowTrack, LiquidityMap, PoolFlowMap, ScreenerResponse, State, TokenRow } from '../../shared/types.ts';
import { plain } from '../../shared/marks.ts';
import { say, slot } from '../copy/render.ts';
import { flowsOf, flowTrack, flowWindowOk } from '../lifecycle/liquidity.ts';
import { hotRows } from '../lifecycle/heat.ts';
import { rowsOf, snapshotHistory, snapshotNear } from '../store.ts';

const hour = 3600000;

/** DEX ids grouped under one venue name, as on Token Screener. */
const venue = (id: string) => ({
  'pump-fun': 'Pump.fun', pumpswap: 'PumpSwap', raydium: 'Raydium', 'raydium-clmm': 'Raydium', 'raydium-cp': 'Raydium',
  'raydium-launchlab': 'LaunchLab', meteora: 'Meteora', 'meteora-damm-v2': 'Meteora', 'meteora-dbc': 'Meteora DBC', orca: 'Orca',
} as Record<string, string>)[id] ?? id;

const flowRow = (row: TokenRow): FlowRow => ({
  mint: row.mint, pool: row.pool, symbol: row.symbol, name: row.name, image: row.image, state: row.state, trending: row.trendingRank != null,
  wallets24h: row.metrics.wallets.h24,
  dex: venue(row.dex), launchpad: row.launchpad, flow: row.liquidity!, golden: row.golden?.stage ?? null, durability: row.durability ?? null,
});

/**
 * The track record: flows read `outcomeHours` before the snapshot (against the reading `hours` before that) and the
 * state of the same tokens in the snapshot. Null while the history is too short.
 */
export async function liquidityTrack(asOf: Date, outcome: { mint: string; state: State }[]): Promise<FlowTrack | null> {
  const thenAt = await snapshotNear(new Date(asOf.getTime() - m.liquidityFlow.outcomeHours * hour), asOf, (m.liquidityFlow.outcomeHours - m.liquidityFlow.toleranceHours) * hour);
  if (!thenAt || Math.abs((asOf.getTime() - thenAt.asOf.getTime()) / hour - m.liquidityFlow.outcomeHours) > m.liquidityFlow.toleranceHours) return null;
  const beforeAt = await snapshotNear(new Date(thenAt.asOf.getTime() - m.liquidityFlow.hours * hour), thenAt.asOf, (m.liquidityFlow.hours - m.liquidityFlow.toleranceHours) * hour);
  if (!beforeAt || !flowWindowOk(thenAt.asOf, beforeAt.asOf)) return null;
  const [thenRows, beforeRows] = await Promise.all([rowsOf(thenAt.id, thenAt.asOf), rowsOf(beforeAt.id, beforeAt.asOf)]);
  const flows = flowsOf(thenRows, { asOf: beforeAt.asOf, rows: beforeRows }, thenAt.asOf);
  return flowTrack({ asOf: thenAt.asOf, rows: thenRows, flows }, { asOf, rows: outcome });
}

type Group = { tokens: number; inflow: number; outflow: number; before: number; now: number };
const tally = <K extends string>(rows: TokenRow[], key: (row: TokenRow) => K) => {
  const groups = new Map<K, Group>();
  for (const row of rows) {
    const flow = row.liquidity!;
    const group = groups.get(key(row)) ?? { tokens: 0, inflow: 0, outflow: 0, before: 0, now: 0 };
    group.tokens++;
    if (flow.level === 'Inflow') group.inflow++;
    if (flow.level === 'Outflow') group.outflow++;
    group.before += flow.reserveBefore ?? 0;
    group.now += flow.reserveNow ?? 0;
    groups.set(key(row), group);
  }
  return groups;
};

/** GET /api/liquidity, from the Token Screener rows of one snapshot. docs/METHODOLOGY.md#liquidity-flow. */
export async function liquidityMap(data: ScreenerResponse): Promise<LiquidityMap> {
  const asOf = data.meta.asOf ? new Date(data.meta.asOf) : null;
  const counts: Record<FlowLevel, number> = { Inflow: 0, Outflow: 0, Steady: 0, Unknown: 0 };
  const empty: LiquidityMap = { meta: data.meta, snapshotId: data.snapshotId ?? null, hours: m.liquidityFlow.hours, read: 0, counts, inflow: [], outflow: [], removed: [], byDex: [], byState: [], track: null, hot: { count: 0, read: 0, rows: [], text: [] }, leaders: { added: null, lost: null }, text: [], notices: [], post: [] };
  if (!asOf) return empty;
  const seed = asOf.toISOString();
  const classified = data.tokens.filter((row) => row.state !== 'Unknown' && row.liquidity);
  for (const row of classified) counts[row.liquidity!.level]++;
  const read = classified.filter((row) => row.liquidity!.level !== 'Unknown');
  const byChange = [...read].sort((a, b) => b.liquidity!.change! - a.liquidity!.change!);
  const inflow = byChange.filter((row) => row.liquidity!.level === 'Inflow').slice(0, m.liquidityFlow.rows).map(flowRow);
  const outflow = byChange.filter((row) => row.liquidity!.level === 'Outflow').reverse().slice(0, m.liquidityFlow.rows).map(flowRow);
  const removedAll = read.filter((row) => row.liquidity!.lp === 'removed').sort((a, b) => a.liquidity!.depth! - b.liquidity!.depth!);
  const removed = removedAll.slice(0, m.liquidityFlow.rows).map(flowRow);
  const byDex = [...tally(read, (row) => venue(row.dex))].map(([dex, group]) => ({ dex, ...group })).sort((a, b) => b.tokens - a.tokens);
  const byState = [...tally(read, (row) => row.state)].map(([state, group]) => ({ state, ...group })).sort((a, b) => b.tokens - a.tokens);
  // USD leaders: the largest reserve gain and loss in dollars, where the lists above rank by percent.
  const byUsd = [...read].filter((row) => row.liquidity!.reserveBefore != null && row.liquidity!.reserveNow != null)
    .sort((a, b) => (b.liquidity!.reserveNow! - b.liquidity!.reserveBefore!) - (a.liquidity!.reserveNow! - a.liquidity!.reserveBefore!));
  const usdOf = (row?: TokenRow) => (row ? row.liquidity!.reserveNow! - row.liquidity!.reserveBefore! : 0);
  const leaders = { added: usdOf(byUsd[0]) > 0 ? flowRow(byUsd[0]) : null, lost: usdOf(byUsd.at(-1)) < 0 ? flowRow(byUsd.at(-1)!) : null };
  const hot = hotRows(classified, flowRow, `${seed}|hot`);
  const hours = read[0]?.liquidity!.hours ?? null;
  const window = hours == null ? null : `${Math.round(hours)}h`;
  const params = { flow_move: slot.pct(m.liquidityFlow.move), flow_hours: slot.text(`${m.liquidityFlow.hours}h`) };
  const text: (string | null)[] = [];
  if (!read.length) text.push(say('LIQ_MAP_NONE', 'liquidity_map', params, seed));
  else {
    text.push(say('LIQ_MAP', 'liquidity_map', { ...params, window: slot.text(window), inflow: slot.count(counts.Inflow), outflow: slot.count(counts.Outflow), steady: slot.count(counts.Steady), read: slot.count(read.length) }, seed));
    const net = byDex.map((group) => ({ ...group, net: group.now - group.before })).sort((a, b) => b.net - a.net);
    const gain = net[0]?.net > 0 ? net[0] : null;
    const loss = net.at(-1)?.net! < 0 ? net.at(-1)! : null;
    const dexSlots = { gain: slot.text(gain?.dex), gain_usd: slot.usd(gain?.net), loss: slot.text(loss?.dex), loss_usd: slot.usd(loss ? Math.abs(loss.net) : null) };
    text.push(gain && loss ? say('LIQ_MAP_DEX', 'liquidity_map', dexSlots, seed) : gain ? say('LIQ_MAP_DEX_GAIN', 'liquidity_map', dexSlots, seed) : loss ? say('LIQ_MAP_DEX_LOSS', 'liquidity_map', dexSlots, seed) : null);
    // The state whose tokens lost liquidity most often, among states with enough tokens to compare.
    const worst = byState.filter((group) => group.tokens >= m.segments.minTokens && group.outflow > 0).sort((a, b) => b.outflow / b.tokens - a.outflow / a.tokens)[0];
    if (worst) text.push(say('LIQ_MAP_STATE', 'liquidity_map', { state: slot.text(worst.state), outflow: slot.count(worst.outflow), tokens: slot.count(worst.tokens) }, seed));
    if (removedAll.length) text.push(say('LIQ_MAP_REMOVED', 'liquidity_map', { pools: slot.count(removedAll.length) }, seed));
  }
  const snapshot = data.snapshotId != null ? (await snapshotHistory(data.snapshotId))[0] : null;
  const track = snapshot ? await liquidityTrack(snapshot.asOf, data.tokens) : null;
  const lines = text.filter((line): line is string => !!line);
  // Ticker and signed reserve change, from the stored reading.
  // Two tokens can share a ticker: a post names each ticker once, by its largest move.
  const tickers = (rows: FlowRow[]) => rows.filter((row, index) => rows.findIndex((other) => other.symbol.toUpperCase() === row.symbol.toUpperCase()) === index).slice(0, 3).map((row) => `$${row.symbol.toUpperCase()} ${plain(say('LIQ_INFLOW', 'liquidity_tag', { change: slot.change(row.flow.change) }, seed) ?? '').split(' ').at(-1)}`).join(', ');
  const post = [
    lines[0] ? say('POST_LIQ_MAP', 'x_post', { finding: slot.text(plain(lines[0])) }, seed) : null,
    inflow.length ? say('POST_LIQ_IN', 'x_post', { tokens: slot.text(tickers(inflow)) }, seed) : null,
    outflow.length ? say('POST_LIQ_OUT', 'x_post', { tokens: slot.text(tickers(outflow)) }, seed) : null,
    track?.text[0] ? say('POST_LIQ_TRACK', 'x_post', { finding: slot.text(plain(track.text[0])) }, seed) : null,
    say('ATTRIBUTION', 'x_post', { as_of: slot.time(asOf) }, seed),
  ].filter((line): line is string => !!line).map(plain);
  return {
    ...empty, read: read.length, post, inflow, outflow, removed, byDex, byState, track, hot, leaders,
    text: text.filter((line): line is string => !!line),
    notices: [say('NOTE_LIQUIDITY', 'notice', {}, seed),
      track ? null : say('LIQ_TRACK_NONE', 'liquidity_track', { outcome_hours: slot.count(m.liquidityFlow.outcomeHours) }, seed)].filter((line): line is string => !!line),
  };
}

type PoolGroup = { tokens: number; inflow: number; outflow: number; steady: number; before: number; now: number; net: number };
const groupBy = <K extends string>(rows: TokenRow[], key: (row: TokenRow) => K) => {
  const groups = new Map<K, PoolGroup>();
  for (const row of rows) {
    const flow = row.liquidity!;
    const group = groups.get(key(row)) ?? { tokens: 0, inflow: 0, outflow: 0, steady: 0, before: 0, now: 0, net: 0 };
    group.tokens++;
    if (flow.level === 'Inflow') group.inflow++;
    if (flow.level === 'Outflow') group.outflow++;
    if (flow.level === 'Steady') group.steady++;
    group.before += flow.reserveBefore ?? 0;
    group.now += flow.reserveNow ?? 0;
    group.net = group.now - group.before;
    groups.set(key(row), group);
  }
  return groups;
};

/**
 * Tokens whose main pool changed between two readings: the pool stored with the earlier observation (`metrics.pool`,
 * from v0.11) against the pool read now. A row without a stored earlier pool is not a switch. Largest new reserve first.
 */
export function mainPoolSwitches(rows: TokenRow[], before: Map<string, Pick<TokenRow, 'metrics'>>): PoolFlowMap['switches']['rows'] {
  return rows.flatMap((row) => {
    const then = before.get(row.mint);
    const poolBefore = then?.metrics.pool;
    const poolNow = row.metrics.pool ?? row.pool;
    if (!then || !poolBefore || !poolNow || poolBefore === poolNow) return [];
    return [{ mint: row.mint, symbol: row.symbol, image: row.image, state: row.state, venue: venue(row.dex), launchpad: row.launchpad,
      poolBefore, poolNow, reserveBefore: then.metrics.reserveUsd ?? null, reserveNow: row.metrics.reserveUsd ?? null }];
  }).sort((a, b) => (b.reserveNow ?? 0) - (a.reserveNow ?? 0));
}

/**
 * GET /api/liquidity/pools, for Survival Study: how liquidity moved between pools rather than which tokens moved. The
 * reserve of pools read twice, grouped by venue (DEX) and by launchpad, and the tokens whose main pool changed between
 * the two readings, the old pool's reserve against the new one's. docs/METHODOLOGY.md#liquidity-flow.
 */
export async function poolFlows(data: ScreenerResponse): Promise<PoolFlowMap> {
  const empty: PoolFlowMap = { meta: data.meta, snapshotId: data.snapshotId ?? null, hours: m.liquidityFlow.hours, window: null, read: 0, venues: [], launchpads: [], switches: { count: 0, read: 0, rows: [], into: [] }, text: [], notices: [] };
  const asOf = data.meta.asOf ? new Date(data.meta.asOf) : null;
  if (!asOf) return empty;
  const seed = `${asOf.toISOString()}|pools`;
  const read = data.tokens.filter((row) => row.state !== 'Unknown' && row.liquidity && row.liquidity.level !== 'Unknown');
  const venues = [...groupBy(read, (row) => venue(row.dex))].map(([name, group]) => ({ name, ...group })).sort((a, b) => b.before + b.now - (a.before + a.now));
  const launchpads = [...groupBy(read, (row) => row.launchpad)].map(([name, group]) => ({ name, ...group })).sort((a, b) => b.tokens - a.tokens);
  // Main-pool switches: the pool stored with the earlier observation differs from the pool read now.
  const thenAt = await snapshotNear(new Date(asOf.getTime() - m.liquidityFlow.hours * hour), asOf, (m.liquidityFlow.hours - m.liquidityFlow.toleranceHours) * hour);
  const before = thenAt && flowWindowOk(asOf, thenAt.asOf) ? new Map((await rowsOf(thenAt.id, thenAt.asOf)).map((row) => [row.mint, row])) : null;
  const switched = before ? mainPoolSwitches(data.tokens, before) : [];
  const intoMap = new Map<string, number>();
  for (const row of switched) intoMap.set(row.venue, (intoMap.get(row.venue) ?? 0) + 1);
  const into = [...intoMap].map(([name, tokens]) => ({ name, tokens })).sort((a, b) => b.tokens - a.tokens);
  const hours = thenAt ? (asOf.getTime() - thenAt.asOf.getTime()) / hour : read[0]?.liquidity!.hours ?? null;
  const window = hours == null ? null : `${Math.round(hours)}h`;
  const params = { flow_move: slot.pct(m.liquidityFlow.move), flow_hours: slot.text(`${m.liquidityFlow.hours}h`), window: slot.text(window) };
  const text: (string | null)[] = [];
  if (!read.length) text.push(say('LIQ_POOLS_NONE', 'liquidity_pools', params, seed));
  else {
    const before = read.reduce((sum, row) => sum + (row.liquidity!.reserveBefore ?? 0), 0);
    const now = read.reduce((sum, row) => sum + (row.liquidity!.reserveNow ?? 0), 0);
    text.push(say('LIQ_POOLS', 'liquidity_pools', { ...params, read: slot.count(read.length), venues: slot.count(venues.length), before: slot.usd(before), now: slot.usd(now) }, seed));
    const ranked = [...venues].sort((a, b) => b.net - a.net);
    const gain = ranked[0]?.net > 0 ? ranked[0] : null;
    const loss = ranked.at(-1)?.net! < 0 ? ranked.at(-1)! : null;
    if (gain) text.push(say('LIQ_POOLS_GAIN', 'liquidity_pools', { ...params, venue: slot.text(gain.name), usd: slot.usd(gain.net), tokens: slot.count(gain.tokens), inflow: slot.count(gain.inflow) }, seed));
    if (loss) text.push(say('LIQ_POOLS_LOSS', 'liquidity_pools', { ...params, venue: slot.text(loss.name), usd: slot.usd(Math.abs(loss.net)), tokens: slot.count(loss.tokens), outflow: slot.count(loss.outflow) }, seed));
    // The launchpad whose pools lost liquidity most often, among launchpads with enough pools to compare.
    const worst = launchpads.filter((group) => group.tokens >= m.segments.minTokens && group.outflow > 0).sort((a, b) => b.outflow / b.tokens - a.outflow / a.tokens)[0];
    if (worst) text.push(say('LIQ_POOLS_LAUNCHPAD', 'liquidity_pools', { ...params, launchpad: slot.text(worst.name), outflow: slot.count(worst.outflow), tokens: slot.count(worst.tokens) }, seed));
  }
  if (before) text.push(switched.length
    ? say('LIQ_POOLS_SWITCH', 'liquidity_pools', { ...params, count: slot.count(switched.length), venue: slot.text(into[0]?.name), into: slot.count(into[0]?.tokens) }, seed)
    : say('LIQ_POOLS_NO_SWITCH', 'liquidity_pools', params, seed));
  return {
    ...empty, window: hours, read: read.length, venues, launchpads,
    switches: { count: switched.length, read: before?.size ?? 0, rows: switched.slice(0, m.liquidityFlow.rows), into },
    text: text.filter((line): line is string => !!line),
    notices: [say('NOTE_LIQUIDITY', 'notice', {}, seed)].filter((line): line is string => !!line),
  };
}
