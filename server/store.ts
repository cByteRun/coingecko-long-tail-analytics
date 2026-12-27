import { methodology } from '../shared/methodology.ts';
import type { ExitLevel, Meta, Metrics, OutcomeTable, Sector, State, StateCode, TokenRow, Transition } from '../shared/types.ts';
import { unpackSignals } from './storage/signals.ts';
import { cleanArchivedEvidence, legacyCode, stateReason, stateShort, transitionDetail, type TransitionMetrics } from './copy/narratives.ts';
import { format, slot, type Slot } from './copy/render.ts';
import { poolAge, zombieSignals } from './detectors/zombie.ts';
import { moveCheck, tally, type MoveCheck, type MoveTally } from './lifecycle/confirm.ts';
import { holdPick, type HoldPick } from './lifecycle/retention.ts';
import { probeExit } from './exit.ts';
import { sourceMode } from './coingecko.ts';
import type { StoredEvidence, StoredMove } from './storage/format.ts';
import { storeWritable, writeStored } from './storage/files.ts';
import { evidence, history, movesOn, readManifest, snapshot as readSnapshot, timeline, tokens, writeStore } from './storage/store.ts';
import { invalidateReads, readCache } from './read-cache.ts';

/** The questions screens ask of the snapshot store. The files behind them are in server/storage, docs/ARCHITECTURE.md#storage. */

const hour = 3600000;
const iso = (time: number) => new Date(time).toISOString();
const classified = (move: { from: State; to: State }) => move.from !== 'Unknown' && move.to !== 'Unknown';

export interface SnapshotRef { id: number; asOf: Date; source: string }

/** Snapshots stored in full, newest first. */
async function stored(): Promise<SnapshotRef[]> {
  return (await readManifest()).snapshots.map(({ id, asOf, source }) => ({ id, asOf: new Date(asOf), source })).reverse();
}

export async function latestSnapshot(): Promise<SnapshotRef | null> {
  return (await stored())[0] ?? null;
}

/**
 * Version of the stored data that screens read, with the newest snapshot. Every write moves it, so a server that did not
 * write drops its caches on the next request.
 */
export async function dataVersion(): Promise<string> {
  const { version, snapshots } = await readManifest();
  return `${version}|${snapshots.at(-1)?.id ?? 0}`;
}

/** After a write that changes what screens show: drop this server's caches. */
export const dataChanged = invalidateReads;

/** The newest snapshots stored in full, or the one with this ID. */
export async function snapshotHistory(id?: number): Promise<SnapshotRef[]> {
  const list = await stored();
  return id === undefined ? list.slice(0, 96) : list.filter((item) => item.id === id);
}

/** Snapshots taken after `from` up to and including `until`: the denominator of a run's snapshot count. */
export async function snapshotsTaken(from: Date, until: Date): Promise<number> {
  return (await timeline()).snapshots.filter(({ at }) => at > from.getTime() && at <= until.getTime()).length;
}

/** The methodology version recorded with the snapshot taken at `asOf`; null for snapshots taken before versions were recorded. */
export async function snapshotVersion(asOf: Date): Promise<string | null> {
  return (await timeline()).snapshots.find(({ at }) => at === asOf.getTime())?.methodology ?? null;
}

/** Evidence stored with a move, or null. */
export async function storedEvidence(mint: string, moveAt: Date) {
  const row = await evidence(mint, moveAt.toISOString());
  return row && { ...row, readAt: new Date(row.readAt) };
}

/** Keeps the first read after a move; a later read never replaces it. A hosted deployment keeps none: its files are fixed. */
export async function storeEvidence(row: StoredEvidence) {
  const key = `${row.mint}|${row.moveAt}`;
  if (!storeWritable() || (await readManifest()).evidence[key]) return;
  await writeStore(async (draft) => {
    draft.manifest.evidence[key] ??= await writeStored(`evidence/${row.mint}-${Date.parse(row.moveAt)}`, row);
  });
}

const nearest = <T extends { asOf: Date }>(list: T[], target: number): T | null =>
  [...list].sort((a, b) => Math.abs(a.asOf.getTime() - target) - Math.abs(b.asOf.getTime() - target) || a.asOf.getTime() - b.asOf.getTime())[0] ?? null;

/** Snapshot closest to the target time among snapshots at least `minAgeMs` older than the reference. */
export async function snapshotNear(target: Date, reference: Date, minAgeMs = hour): Promise<SnapshotRef | null> {
  return nearest((await stored()).filter(({ asOf }) => asOf.getTime() <= reference.getTime() - minAgeMs), target.getTime());
}

/** The snapshot nearest `hours` before `asOf`, within `toleranceHours`: the earlier side of a 6h or 24h comparison. */
const pairOf = (list: SnapshotRef[], asOf: Date, hours: number, toleranceHours: number) => nearest(
  list.filter((item) => Math.abs(asOf.getTime() - item.asOf.getTime() - hours * hour) <= toleranceHours * hour), asOf.getTime() - hours * hour);

/** Most recent earlier snapshot with a classified token whose pool reserve is readable against its nearest baseline. */
export async function previousLiquiditySnapshot(asOf: Date): Promise<number | undefined> {
  const { hours, toleranceHours } = methodology.liquidityFlow;
  const [list, known] = await Promise.all([stored(), tokens()]);
  for (const candidate of list.filter((item) => item.asOf < asOf).slice(0, 96)) {
    const baseline = pairOf(list, candidate.asOf, hours, toleranceHours);
    if (!baseline) continue;
    const [now, then] = await Promise.all([readSnapshot(candidate.id), readSnapshot(baseline.id)]);
    const earlier = new Map(then!.rows.map((row) => [row.mint, row]));
    const readable = now!.rows.some((row) => {
      const before = earlier.get(row.mint);
      const pool = known.get(row.mint)?.pool;
      return !!before && row.state !== 'Unknown' && row.metrics.reserveUsd != null && before.metrics.reserveUsd! > 0
        && (row.metrics.pool ?? pool) === (before.metrics.pool ?? pool);
    });
    if (readable) return candidate.id;
  }
}

/** The snapshot taken at an exact time, and how many snapshots were stored after it. */
export async function snapshotAt(asOf: Date) {
  const at = asOf.getTime();
  const [list, { snapshots }] = await Promise.all([stored(), timeline()]);
  const found = snapshots.find((item) => item.at === at);
  return found ? { id: found.id, asOf: new Date(at), source: list.find((item) => item.id === found.id)?.source ?? '', later: snapshots.filter((item) => item.at > at).length } : null;
}

export async function meta(snapshot: SnapshotRef | null): Promise<Meta> {
  const { taken } = await readManifest();
  return {
    asOf: snapshot?.asOf.toISOString() ?? null,
    snapshotId: snapshot?.id,
    source: sourceMode(),
    snapshots: taken,
    collecting: taken < 2,
    methodology: methodology.version,
  };
}

type SnapshotRow = TokenRow & { transitionTo: State | null };
// Token metadata can be refreshed by collection, even when the observation itself is historical.
// Dropped when the data version moves (`dataChanged`); the TTL only bounds memory.
const cachedSnapshotRows = readCache<SnapshotRow[]>(12, 30 * 60_000);

export async function rowsOf(snapshotId: number, until?: Date): Promise<SnapshotRow[]> {
  const rows = await cachedSnapshotRows(`${snapshotId}|${until?.getTime() ?? ''}`, () => loadRows(snapshotId, until));
  // Autopsy may enrich the token profile in place. Keep that change local to the requesting view.
  return rows.map((row) => ({ ...row }));
}

async function loadRows(snapshotId: number, until?: Date): Promise<SnapshotRow[]> {
  const [snapshot, known, line] = await Promise.all([readSnapshot(snapshotId), tokens(), timeline()]);
  if (!snapshot) return [];
  return snapshot.rows.flatMap((s) => {
    const t = known.get(s.mint);
    if (!t) return [];
    const change = line.lastMove(s.mint, until?.getTime());
    const row: TokenRow = {
      mint: t.mint, pool: t.pool, symbol: t.symbol, name: t.name, image: t.image, dex: t.dex, launchpad: t.launchpad,
      sector: t.sector as Sector, poolCreatedAt: t.poolCreatedAt, firstSeenAt: t.firstSeenAt,
      sources: t.sources, trendingRank: s.trendingRank, metrics: s.metrics, state: s.state,
      previousState: change?.from ?? null, changedAt: change ? iso(change.at) : null,
      score: s.score, signals: unpackSignals(s.signals), code: 'STATE_ALIVE', why: cleanArchivedEvidence(s.why), reason: '',
    };
    row.code = (s.code as StateCode | null) ?? legacyCode(row);
    // Rows stored before codes were persisted get their reason from the templates too.
    if (!s.code) row.signals = zombieSignals(row.metrics, undefined, poolAge(row.poolCreatedAt, Date.parse(snapshot.asOf)));
    if (!s.code) row.why = stateReason({ ...row, previousState: null }, `${row.mint}|${snapshot.asOf}`) || row.why;
    row.reason = stateShort(row);
    return [{ ...row, transitionTo: change?.to ?? null }];
  });
}

/** The newest snapshot stored in full that holds this token. */
export async function latestTokenSnapshot(mint: string): Promise<SnapshotRef | null> {
  const [list, line] = await Promise.all([stored(), timeline()]);
  const read = new Set(line.readings(mint).map(({ t }) => t));
  return list.find((item) => read.has(item.asOf.getTime())) ?? null;
}

/** Before-and-after values of the metrics the lifecycle rules read, for a transition. A pair with a missing side is left out. */
function metricPairs(before: TransitionMetrics, after: TransitionMetrics, beforeScore: number, afterScore: number) {
  const pairs: [string, Slot | null, Slot | null][] = [
    ['Pool reserve', slot.usd(before.reserveUsd), slot.usd(after.reserveUsd)],
    ['Volume 24h', slot.usd(before.volume.h24), slot.usd(after.volume.h24)],
    ['Trades 24h', slot.count(before.trades.h24), slot.count(after.trades.h24)],
    ['Wallets 24h', slot.count(before.wallets.h24), slot.count(after.wallets.h24)],
    ['Zombie signals', slot.count(beforeScore), slot.count(afterScore)],
  ];
  return pairs.filter((pair): pair is [string, Slot, Slot] => !!pair[1] && !!pair[2])
    .map(([label, a, b]) => ({ label, before: format(a), after: format(b) }));
}

/** Moves newest first, read day by day, or from one token's history. */
async function* storedMoves(since: number, until: number, mint?: string): AsyncGenerator<StoredMove> {
  // Newest snapshot first; the moves of one snapshot keep their stored order (the sort is stable).
  const newest = (moves: StoredMove[]) => moves.filter(inside).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const inside = (move: StoredMove) => Date.parse(move.at) >= since && Date.parse(move.at) <= until;
  if (mint) { yield* newest((await history(mint)).moves); return; }
  for (const day of Object.keys((await readManifest()).moves).sort().reverse()) {
    if (Date.parse(day) > until || Date.parse(day) + 24 * hour <= since) continue;
    yield* newest(await movesOn(day));
  }
}

/** `classified` keeps moves between two classified states: a first classification out of Unknown, or a fall into it, is a data gap, not a lifecycle move. */
export async function recentTransitions(limit: number, since?: Date, mint?: string, until?: Date, onlyClassified = false): Promise<Transition[]> {
  const known = await tokens();
  const list: Transition[] = [];
  for await (const move of storedMoves(since?.getTime() ?? 0, until?.getTime() ?? Infinity, mint)) {
    if (list.length >= limit) break;
    const token = known.get(move.mint);
    if (!token || (onlyClassified && !classified(move))) continue;
    const { before, now } = move;
    const reason = cleanArchivedEvidence(move.reason);
    list.push({
      mint: move.mint, symbol: token.symbol, name: token.name, image: token.image, from: move.from, to: move.to, at: move.at, reason,
      detail: transitionDetail(move.from, move.to, move.at, reason, before, now),
      marketCapUsd: now?.metrics.marketCapUsd ?? now?.metrics.fdvUsd ?? null, volume24h: now?.metrics.volume.h24 ?? null,
      poolCreatedAt: token.poolCreatedAt,
      changes: before && now ? metricPairs(before.metrics, now.metrics, before.score, now.score) : [],
    });
  }
  return list;
}

export async function screenerTransitionCounts(since: Date, until?: Date) {
  const moves = (await timeline()).moves().filter((move) => move.at >= since.getTime() && move.at <= (until?.getTime() ?? Infinity));
  return {
    total: moves.length,
    reviving: moves.filter((move) => move.from === 'Zombie' && move.to === 'Reviving').length,
    classified: moves.filter(classified).length,
  };
}

/** The latest move per token between two classified states in a window, for the Market Pulse daily brief. */
export async function lifecycleMoves(since: Date, until: Date, mints?: string[]) {
  if (mints?.length === 0) return [];
  const wanted = mints && new Set(mints);
  const latest = new Map<string, { mint: string; from: State; to: State; at: string; reason: string }>();
  for await (const move of storedMoves(since.getTime() + 1, until.getTime())) {
    if (!classified(move) || latest.has(move.mint) || (wanted && !wanted.has(move.mint))) continue;
    latest.set(move.mint, { mint: move.mint, from: move.from, to: move.to, at: move.at, reason: cleanArchivedEvidence(move.reason) });
  }
  return [...latest.values()].sort((a, b) => (a.mint < b.mint ? -1 : 1));
}

/** Each mint's stored observation nearest `target`, within `toleranceMs` of it: the earlier reading of a Liquidity Flow. */
export async function observationsNear(mints: string[], target: Date, toleranceMs: number): Promise<Map<string, { asOf: Date; metrics: Metrics }>> {
  const found = new Map<string, { asOf: Date; metrics: Metrics }>();
  if (!mints.length) return found;
  const distance = (item: SnapshotRef) => Math.abs(item.asOf.getTime() - target.getTime());
  const wanted = new Set(mints);
  for (const item of (await stored()).filter((ref) => distance(ref) <= toleranceMs).sort((a, b) => distance(a) - distance(b))) {
    for (const row of (await readSnapshot(item.id))!.rows) {
      if (wanted.has(row.mint) && !found.has(row.mint)) found.set(row.mint, { asOf: item.asOf, metrics: row.metrics });
    }
  }
  return found;
}

/** A token's readings with full metrics, oldest first: those of the snapshots stored in full, and its last one. */
export async function tokenHistory(mint: string) {
  return (await history(mint)).readings.map((row) => ({ ...row, asOf: new Date(row.at) }));
}

/** A token's state at every snapshot of the last `history.days`, oldest first, also at the thinned ones. */
export async function stateReadings(mint: string, until: Date): Promise<{ asOf: Date; state: State }[]> {
  return (await timeline()).readings(mint, until.getTime()).map(({ t, state }) => ({ asOf: new Date(t), state }));
}

/** The picked reading of each token for Golden retention, by `holdPick` in lifecycle/retention.ts. */
export async function goldenPicks(until: Date): Promise<HoldPick[]> {
  const line = await timeline();
  const picks: HoldPick[] = [];
  for (const mint of line.tokens.keys()) {
    const pick = holdPick(line.readings(mint, until.getTime()));
    if (pick) picks.push(pick);
  }
  return picks;
}

/**
 * What came next, docs/METHODOLOGY.md#decision-strip: for every token and state, its first stored reading in that state
 * up to `strip.outcomeHours` before `until`, paired with its first reading at least `strip.outcomeHours` later and within
 * `strip.outcomeToleranceHours` of it. Counted by earlier state, depth band and later state; tokens are not weighted
 * by how often they were read. Cached per data version and `until`.
 */
export type OutcomePair = { from: State; band: ExitLevel; to: State; n: number; since: string | null };
const outcomes = readCache<OutcomePair[]>(8, 30 * 60_000);
export const stateOutcomes = (until: Date) => outcomes(String(until.getTime()), () => loadOutcomes(until.getTime()));

/** The outcome table screens ship: what came next by first-reading state and depth band, with its earliest reading. */
export async function outcomeTable(until: Date): Promise<OutcomeTable> {
  const pairs = await stateOutcomes(until);
  return {
    hours: methodology.strip.outcomeHours,
    since: pairs.map((pair) => pair.since).filter((at): at is string => !!at).sort()[0] ?? null,
    rows: pairs.map(({ from, band, to, n }) => ({ from, band, to, n })),
  };
}

async function loadOutcomes(until: number): Promise<OutcomePair[]> {
  const span = methodology.strip.outcomeHours * hour;
  const tolerance = methodology.strip.outcomeToleranceHours * hour;
  const line = await timeline();
  const counts = new Map<string, OutcomePair & { first: number }>();
  for (const mint of line.tokens.keys()) {
    const seen = new Set<State>();
    for (const { t, state, reserve } of line.readings(mint, until - span)) {
      if (seen.has(state)) continue;
      seen.add(state);
      const next = line.next(mint, t + span - 1, until);
      if (!next || next.t > t + span + tolerance) continue;
      // Depth band of the first reading: the `positionProbeUsd` reference position against the stored reserve, as Exit Capacity reads it.
      const band = probeExit(reserve).level;
      const key = `${state}|${band}|${next.state}`;
      const pair = counts.get(key);
      if (pair) { pair.n++; pair.first = Math.min(pair.first, t); } else counts.set(key, { from: state, band, to: next.state, n: 1, since: null, first: t });
    }
  }
  return [...counts.values()].sort((a, b) => (a.from + a.band + a.to < b.from + b.band + b.to ? -1 : 1)).map(({ first, ...pair }) => ({ ...pair, since: iso(first) }));
}

/** Sum of reserve and volume over trending tokens for every snapshot in a window. */
export async function trendingSeries(since: Date) {
  return (await timeline()).snapshots.flatMap(({ at, trending }) => (trending && at >= since.getTime() ? [{ t: at, ...trending }] : []));
}

/**
 * Every move between classified states in a window with its confirmation: the token's next observation after the
 * move, up to `until`. See docs/METHODOLOGY.md#move-confirmation.
 */
export async function moveChecks(since: Date, until: Date, mints?: string[]): Promise<{ mint: string; from: State; to: State; at: string; check: MoveCheck; nextAt: string | null }[]> {
  if (mints?.length === 0) return [];
  const wanted = mints && new Set(mints);
  const line = await timeline();
  return line.moves().filter((move) => move.at > since.getTime() && move.at <= until.getTime() && classified(move) && (!wanted || wanted.has(move.mint))).map((move) => {
    const next = line.next(move.mint, move.at, until.getTime());
    return {
      mint: move.mint, from: move.from, to: move.to, at: iso(move.at), check: moveCheck(move.from, move.to, next?.state ?? null),
      // The time of the first later observation: when the move was read again (an Unknown read leaves it pending).
      nextAt: next && next.state !== 'Unknown' ? iso(next.t) : null,
    };
  });
}

/** Totals for one classified move pair across the stored history, keeping the first reread rule. */
export async function movePairTally(until: Date, from: State, to: State): Promise<MoveTally & { since: string | null }> {
  const checks = (await moveChecks(new Date(0), until)).filter((move) => move.from === from && move.to === to);
  return { ...tally(checks.map((move) => move.check)), since: checks[0]?.at ?? null };
}

/**
 * Observations of each token after the start of its current run, up to `until`: the last move, or the first observation
 * when the token never moved. Same run as State Durability on Token Autopsy.
 */
export async function heldSince(mints: string[], until: Date): Promise<Map<string, { since: string; snapshots: number }>> {
  const line = await timeline();
  const map = new Map<string, { since: string; snapshots: number }>();
  for (const mint of mints) {
    const readings = line.readings(mint, until.getTime());
    if (!readings.length) continue;
    const since = line.lastMove(mint, until.getTime())?.at ?? readings[0].t;
    map.set(mint, { since: iso(since), snapshots: readings.filter(({ t }) => t > since).length });
  }
  return map;
}
