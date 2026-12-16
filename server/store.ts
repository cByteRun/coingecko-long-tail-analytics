import { and, desc, eq, getTableColumns, lte, sql } from 'drizzle-orm';
import { methodology } from '../shared/methodology.ts';
import type { ExitLevel, Meta, Metrics, OutcomeTable, Sector, Source, State, StateCode, TokenRow, Transition } from '../shared/types.ts';
import { unpackSignals } from './db/signal-storage.ts';
import { cleanArchivedEvidence, legacyCode, stateReason, stateShort, transitionDetail, type TransitionMetrics } from './copy/narratives.ts';
import { format, slot, type Slot } from './copy/render.ts';
import { poolAge, zombieSignals } from './detectors/zombie.ts';
import { moveCheck, type MoveCheck, type MoveTally } from './lifecycle/confirm.ts';
import type { HoldPick } from './lifecycle/retention.ts';
import { sourceMode } from './coingecko.ts';
import { db } from './db/client.ts';
import { eventEvidence, snapshots, tokens, tokenStates, transitions } from './db/schema.ts';
import { invalidateReads, readCache } from './read-cache.ts';

export interface SnapshotRef { id: number; asOf: Date; source: string }

export async function latestSnapshot(): Promise<SnapshotRef | null> {
  const database = await db();
  const [row] = await database.select({ id: snapshots.id, asOf: snapshots.asOf, source: snapshots.source })
    .from(snapshots).orderBy(desc(snapshots.asOf)).limit(1);
  return row ?? null;
}

/**
 * Version of the stored data that screens read: the `data_version` sequence, moved by every write that changes them, with
 * the newest snapshot. Each instance compares it on a read and drops its caches when it moved, so an instance that did
 * not write still serves the new data on its next request.
 */
export async function dataVersion(): Promise<string> {
  const database = await db();
  const { rows: [row] } = await database.execute<{ version: string; latest: number | null }>(sql`
    select (select case when is_called then last_value else 0 end from data_version)::text as version, (select id from snapshots order by as_of desc limit 1) as latest`);
  return `${row?.version ?? 0}|${row?.latest ?? 0}`;
}

/** Record a write that changes what screens show: move the shared version and drop this instance's caches. */
export async function dataChanged() {
  const database = await db();
  await database.execute(sql`select nextval('data_version')`);
  invalidateReads();
}

export async function snapshotHistory(id?: number): Promise<SnapshotRef[]> {
  const database = await db();
  return database.select({ id: snapshots.id, asOf: snapshots.asOf, source: snapshots.source }).from(snapshots)
    .where(sql`exists (select 1 from token_states s where s.snapshot_id = ${snapshots.id}) ${id === undefined ? sql`` : sql`and ${snapshots.id} = ${id}`}`)
    .orderBy(desc(snapshots.asOf)).limit(id === undefined ? 96 : 1);
}

/** Snapshots with stored states after `from` up to and including `until`: the denominator of a run's snapshot count. */
export async function snapshotsTaken(from: Date, until: Date): Promise<number> {
  const database = await db();
  const [row] = await database.select({ n: sql<number>`count(*)::int` }).from(snapshots)
    .where(sql`${snapshots.asOf} > ${from} and ${snapshots.asOf} <= ${until} and exists (select 1 from token_states s where s.snapshot_id = ${snapshots.id})`);
  return Number(row?.n ?? 0);
}

/** The methodology version recorded with the snapshot taken at `asOf`; null for snapshots taken before versions were recorded. */
export async function snapshotVersion(asOf: Date): Promise<string | null> {
  const database = await db();
  const [row] = await database.select({ payload: snapshots.payload }).from(snapshots).where(eq(snapshots.asOf, asOf)).limit(1);
  return row?.payload?.methodology ?? null;
}

/** Evidence stored with a move, or null. */
export async function storedEvidence(mint: string, moveAt: Date) {
  const database = await db();
  const [row] = await database.select().from(eventEvidence).where(and(eq(eventEvidence.mint, mint), eq(eventEvidence.moveAt, moveAt))).limit(1);
  return row ?? null;
}

/** Keeps the first read after a move; a later read never replaces it. */
export async function storeEvidence(row: typeof eventEvidence.$inferInsert) {
  const database = await db();
  await database.insert(eventEvidence).values(row).onConflictDoNothing();
}

/** Snapshot closest to the target time among snapshots at least `minAgeMs` older than the reference. */
export async function snapshotNear(target: Date, reference: Date, minAgeMs = 3600000): Promise<SnapshotRef | null> {
  const database = await db();
  const result = await database.execute<{ id: number; as_of: string; source: string }>(sql`
    select id, as_of, source from snapshots where as_of <= ${new Date(reference.getTime() - minAgeMs)}
      and exists (select 1 from token_states s where s.snapshot_id = snapshots.id)
    order by abs(extract(epoch from (as_of - ${target}::timestamptz))), as_of, id limit 1`);
  const row = result.rows[0];
  return row ? { id: row.id, asOf: new Date(row.as_of), source: row.source } : null;
}

/** Most recent earlier snapshot with a classified token whose pool reserve is readable against its nearest baseline. */
export async function previousLiquiditySnapshot(asOf: Date): Promise<number | undefined> {
  const database = await db();
  const { hours, toleranceHours } = methodology.liquidityFlow;
  const { rows: [row] } = await database.execute<{ id: number }>(sql`
    with recent as (
      select id, as_of from snapshots where as_of < ${asOf}
        and exists (select 1 from token_states where snapshot_id = snapshots.id)
      order by as_of desc, id desc limit 96
    )
    select recent.id from recent
    join lateral (
      select id from snapshots
      where as_of between recent.as_of - (${hours + toleranceHours} * interval '1 hour')
        and recent.as_of - (${hours - toleranceHours} * interval '1 hour')
        and exists (select 1 from token_states where snapshot_id = snapshots.id)
      order by abs(extract(epoch from (as_of - (recent.as_of - ${hours} * interval '1 hour')))), as_of, id limit 1
    ) baseline on true
    where exists (
      select 1 from token_states current_read
      join token_states earlier_read on earlier_read.snapshot_id = baseline.id and earlier_read.mint = current_read.mint
      join tokens on tokens.mint = current_read.mint
      where current_read.snapshot_id = recent.id and current_read.state <> 'Unknown'
        and current_read.metrics->>'reserveUsd' is not null and (earlier_read.metrics->>'reserveUsd')::float8 > 0
        and coalesce(current_read.metrics->>'pool', tokens.pool) = coalesce(earlier_read.metrics->>'pool', tokens.pool)
    )
    order by recent.as_of desc, recent.id desc limit 1`);
  return row?.id;
}

/** The snapshot taken at an exact time, and how many snapshots were stored after it. */
export async function snapshotAt(asOf: Date) {
  const database = await db();
  const result = await database.execute<{ id: number; as_of: string; source: string; later: number }>(sql`
    select id, as_of, source, (select count(*)::int from snapshots later where later.as_of > snapshots.as_of) as later
    from snapshots where as_of = ${asOf} limit 1`);
  const row = result.rows[0];
  return row ? { id: row.id, asOf: new Date(row.as_of), source: row.source, later: Number(row.later) } : null;
}

export async function meta(snapshot: SnapshotRef | null): Promise<Meta> {
  const database = await db();
  const [{ count }] = await database.select({ count: sql<number>`count(*)::int` }).from(snapshots);
  return {
    asOf: snapshot?.asOf.toISOString() ?? null,
    snapshotId: snapshot?.id,
    source: sourceMode(),
    snapshots: count,
    collecting: count < 2,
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
  const database = await db();
  const { info: _info, infoAt: _infoAt, ...metadata } = getTableColumns(tokens);
  const last = database.select({ fromState: transitions.fromState, toState: transitions.toState, asOf: transitions.asOf })
    .from(transitions)
    .where(and(eq(transitions.mint, tokenStates.mint), until ? lte(transitions.asOf, until) : undefined))
    .orderBy(desc(transitions.asOf)).limit(1).as('last_move');
  const rows = await database.select({
    state: getTableColumns(tokenStates), token: metadata,
    change: { fromState: last.fromState, toState: last.toState, asOf: last.asOf },
  })
    .from(tokenStates).innerJoin(tokens, eq(tokens.mint, tokenStates.mint)).leftJoinLateral(last, sql`true`)
    .where(eq(tokenStates.snapshotId, snapshotId));
  return rows.map(({ state: s, token: t, change }) => {
    const row: TokenRow = {
      mint: t.mint, pool: t.pool, symbol: t.symbol, name: t.name, image: t.image, dex: t.dex, launchpad: t.launchpad,
      sector: t.sector as Sector, poolCreatedAt: t.poolCreatedAt?.toISOString() ?? null, firstSeenAt: t.firstSeenAt.toISOString(),
      sources: t.sources as Source[], trendingRank: s.trendingRank, metrics: s.metrics as Metrics, state: s.state as State,
      previousState: (change?.fromState ?? null) as State | null, changedAt: change?.asOf?.toISOString() ?? null,
      score: s.score, signals: unpackSignals(s.signals), code: 'STATE_ALIVE', why: cleanArchivedEvidence(s.why), reason: '',
    };
    row.code = (s.code as StateCode | null) ?? legacyCode(row);
    // Rows stored before codes were persisted get their reason from the templates too.
    if (!s.code) row.signals = zombieSignals(row.metrics, undefined, poolAge(row.poolCreatedAt, s.asOf.getTime()));
    if (!s.code) row.why = stateReason({ ...row, previousState: null }, `${row.mint}|${s.asOf.toISOString()}`) || row.why;
    row.reason = stateShort(row);
    return { ...row, transitionTo: (change?.toState ?? null) as State | null };
  });
}

export async function latestTokenSnapshot(mint: string): Promise<SnapshotRef | null> {
  const database = await db();
  const [row] = await database.select({ id: snapshots.id, asOf: snapshots.asOf, source: snapshots.source })
    .from(tokenStates).innerJoin(snapshots, eq(snapshots.id, tokenStates.snapshotId))
    .where(eq(tokenStates.mint, mint)).orderBy(desc(tokenStates.asOf)).limit(1);
  return row ?? null;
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

/** `classified` keeps moves between two classified states: a first classification out of Unknown, or a fall into it, is a data gap, not a lifecycle move. */
export async function recentTransitions(limit: number, since?: Date, mint?: string, until?: Date, classified = false): Promise<Transition[]> {
  const database = await db();
  const result = await database.execute<{
    mint: string; from_state: State; to_state: State; as_of: string; reason: string;
    symbol: string; name: string; image: string | null; pool_created_at: string | null;
    metrics: TransitionMetrics | null; score: number | null;
    before_at: string | null; before_metrics: TransitionMetrics | null; before_score: number | null;
  }>(sql`
    select tr.mint, tr.from_state, tr.to_state, tr.as_of, tr.reason, t.symbol, t.name, t.image, t.pool_created_at,
      current.metrics, current.score, previous.as_of as before_at, previous.metrics as before_metrics, previous.score as before_score
    from transitions tr join tokens t on t.mint = tr.mint
    left join lateral (
      select ${transitionMetrics} as metrics, score from token_states s where s.mint = tr.mint and s.as_of = tr.as_of limit 1
    ) current on true
    left join lateral (
      select as_of, ${transitionMetrics} as metrics, score from token_states s where s.mint = tr.mint and s.as_of < tr.as_of order by s.as_of desc limit 1
    ) previous on true
    where ${since ? sql`tr.as_of >= ${since}` : sql`true`} and ${mint ? sql`tr.mint = ${mint}` : sql`true`}
      and ${until ? sql`tr.as_of <= ${until}` : sql`true`}
      and ${classified ? sql`tr.from_state <> 'Unknown' and tr.to_state <> 'Unknown'` : sql`true`}
    order by tr.as_of desc limit ${limit}`);
  return result.rows.map((row) => ({
    mint: row.mint, symbol: row.symbol, name: row.name, image: row.image, from: row.from_state, to: row.to_state,
    at: new Date(row.as_of).toISOString(), reason: cleanArchivedEvidence(row.reason),
    detail: transitionDetail(row.from_state, row.to_state, new Date(row.as_of).toISOString(), cleanArchivedEvidence(row.reason),
      row.before_at && row.before_metrics && row.before_score != null
        ? { at: new Date(row.before_at).toISOString(), metrics: row.before_metrics, score: row.before_score } : null,
      row.metrics && row.score != null ? { metrics: row.metrics, score: row.score } : null),
    marketCapUsd: row.metrics?.marketCapUsd ?? row.metrics?.fdvUsd ?? null, volume24h: row.metrics?.volume?.h24 ?? null,
    poolCreatedAt: row.pool_created_at ? new Date(row.pool_created_at).toISOString() : null,
    changes: row.before_metrics && row.metrics && row.before_score != null && row.score != null
      ? metricPairs(row.before_metrics, row.metrics, row.before_score, row.score) : [],
  }));
}

const transitionMetrics = sql`jsonb_build_object(
  'reserveUsd', s.metrics->'reserveUsd', 'marketCapUsd', s.metrics->'marketCapUsd', 'fdvUsd', s.metrics->'fdvUsd',
  'volume', jsonb_build_object('h6', s.metrics->'volume'->'h6', 'h24', s.metrics->'volume'->'h24'),
  'trades', jsonb_build_object('h24', s.metrics->'trades'->'h24'),
  'wallets', jsonb_build_object('h6', s.metrics->'wallets'->'h6', 'h24', s.metrics->'wallets'->'h24')
)`;

export async function screenerTransitionCounts(since: Date, until?: Date) {
  const database = await db();
  const recent = database.select({
    fromState: transitions.fromState,
    toState: transitions.toState,
  }).from(transitions).where(sql`${transitions.asOf} >= ${since} and ${until ? sql`${transitions.asOf} <= ${until}` : sql`true`}`)
    .orderBy(desc(transitions.asOf)).limit(5000).as('recent');
  const [counts] = await database.select({
    total: sql<number>`count(*)::int`,
    reviving: sql<number>`(count(*) filter (where ${recent.fromState} = 'Zombie' and ${recent.toState} = 'Reviving'))::int`,
    classified: sql<number>`(count(*) filter (where ${recent.fromState} <> 'Unknown' and ${recent.toState} <> 'Unknown'))::int`,
  }).from(recent);
  return counts;
}

/** The latest move per token between two classified states in a window, for the Market Pulse daily brief. */
export async function lifecycleMoves(since: Date, until: Date, mints?: string[]) {
  if (mints?.length === 0) return [];
  const database = await db();
  const result = await database.execute<{ mint: string; from_state: State; to_state: State; as_of: string; reason: string }>(sql`
    select distinct on (mint) mint, from_state, to_state, as_of, reason from transitions
    where as_of > ${since} and as_of <= ${until} and from_state <> 'Unknown' and to_state <> 'Unknown'
      ${mints ? sql`and mint in (${sql.join(mints.map((mint) => sql`${mint}`), sql`, `)})` : sql``}
    order by mint, as_of desc`);
  return result.rows.map((row) => ({ mint: row.mint, from: row.from_state, to: row.to_state, at: new Date(row.as_of).toISOString(), reason: cleanArchivedEvidence(row.reason) }));
}

/** Each mint's stored observation nearest `target`, within `toleranceMs` of it: the earlier reading of a Liquidity Flow. */
export async function observationsNear(mints: string[], target: Date, toleranceMs: number): Promise<Map<string, { asOf: Date; metrics: Metrics }>> {
  if (!mints.length) return new Map();
  const database = await db();
  const list = sql.join(mints.map((mint) => sql`${mint}`), sql`, `);
  const result = await database.execute<{ mint: string; as_of: string; metrics: Metrics }>(sql`
    select distinct on (mint) mint, as_of, metrics from token_states
    where mint in (${list}) and as_of between ${new Date(target.getTime() - toleranceMs)} and ${new Date(target.getTime() + toleranceMs)}
    order by mint, abs(extract(epoch from (as_of - ${target}::timestamptz)))`);
  return new Map(result.rows.map((row) => [row.mint, { asOf: new Date(row.as_of), metrics: row.metrics }]));
}

export async function tokenHistory(mint: string) {
  const database = await db();
  return database.select({ asOf: tokenStates.asOf, state: tokenStates.state, metrics: tokenStates.metrics, score: tokenStates.score, code: tokenStates.code })
    .from(tokenStates).where(eq(tokenStates.mint, mint)).orderBy(tokenStates.asOf);
}

/**
 * The picked reading of each token for Golden retention, by the rule of `holdPicks` in lifecycle/retention.ts, applied
 * inside the database: only the picks leave it, never the history. Same inputs as the JS rule: the stored Golden state,
 * the reserve read as float8, the first later reading at least `goldenHold.hours` on and within the tolerance.
 */
export async function goldenPicks(until: Date): Promise<HoldPick[]> {
  const database = await db();
  const span = methodology.goldenHold.hours * 3600000;
  const tolerance = methodology.goldenHold.toleranceHours * 3600000;
  const probe = methodology.positionProbeUsd;
  const high = (column: string) => sql.raw(`coalesce(${column} > 0 and ${probe}::float8 / ${column} <= ${methodology.exit.high}::float8, false)`);
  const result = await database.execute<{ golden: boolean; high: boolean; held: boolean; n: number }>(sql`
    with alive as (
      select mint, as_of, state, (metrics->>'reserveUsd')::float8 as reserve
      from token_states where state in ('Alive', 'Golden') and as_of <= ${until}
    ), readable as (
      select a.mint, a.as_of, a.reserve, nxt.state in ('Alive', 'Golden') as held, a.state = 'Golden' as golden
      from alive a
      join lateral (
        select n.state, n.as_of from token_states n
        where n.mint = a.mint and n.as_of >= a.as_of + ${span} * interval '1 millisecond' and n.as_of <= ${until}
        order by n.as_of limit 1
      ) nxt on nxt.as_of <= a.as_of + ${span + tolerance} * interval '1 millisecond'
    ), pick as (
      select distinct on (mint) golden, reserve, held from readable order by mint, golden desc, as_of
    )
    select golden, ${high('reserve')} as high, held, count(*)::int as n from pick group by 1, 2, 3`);
  return result.rows.flatMap((row) => Array.from({ length: Number(row.n) }, () => ({ golden: !!row.golden, high: !!row.high, held: !!row.held })));
}

/**
 * What came next, docs/METHODOLOGY.md#decision-strip: for every token and state, its first stored reading in that state
 * up to `strip.outcomeHours` before `until`, paired with its first reading at least `strip.outcomeHours` later and within
 * `strip.outcomeToleranceHours` of it. Counted inside the database by earlier state and later state; tokens are not weighted
 * by how often they were read. Cached per `until`, since stored history before it does not change.
 */
export type OutcomePair = { from: State; band: ExitLevel; to: State; n: number; since: string | null };
const outcomeCache = new Map<number, Promise<OutcomePair[]>>();
export function stateOutcomes(until: Date) {
  const key = until.getTime();
  let entry = outcomeCache.get(key);
  if (!entry) {
    entry = loadOutcomes(until).catch((error) => { outcomeCache.delete(key); throw error; });
    if (outcomeCache.size > 8) outcomeCache.delete(outcomeCache.keys().next().value!);
    outcomeCache.set(key, entry);
  }
  return entry;
}

/** The outcome table screens ship: what came next by first-reading state and depth band, with its earliest reading. */
export async function outcomeTable(until: Date): Promise<OutcomeTable> {
  const pairs = await stateOutcomes(until);
  return {
    hours: methodology.strip.outcomeHours,
    since: pairs.map((pair) => pair.since).filter((at): at is string => !!at).sort()[0] ?? null,
    rows: pairs.map(({ from, band, to, n }) => ({ from, band, to, n })),
  };
}

async function loadOutcomes(until: Date): Promise<OutcomePair[]> {
  const database = await db();
  const span = methodology.strip.outcomeHours * 3600000;
  const tolerance = methodology.strip.outcomeToleranceHours * 3600000;
  const probe = methodology.positionProbeUsd;
  // Depth band of the first reading: the `positionProbeUsd` reference position against the stored reserve, as Exit Capacity reads it.
  const band = sql.raw(`case when f.reserve is null or f.reserve <= 0 then 'Unknown' when ${probe}::float8 / f.reserve <= ${methodology.exit.high}::float8 then 'High'
    when ${probe}::float8 / f.reserve <= ${methodology.exit.medium}::float8 then 'Medium' else 'Low' end`);
  const result = await database.execute<{ from_state: State; band: ExitLevel; to_state: State; n: number; since: string | null }>(sql`
    with first as (
      select distinct on (mint, state) mint, state, as_of, (metrics->>'reserveUsd')::float8 as reserve from token_states
      where as_of <= ${new Date(until.getTime() - span)} order by mint, state, as_of
    )
    select f.state as from_state, ${band} as band, nxt.state as to_state, count(*)::int as n, min(f.as_of) as since
    from first f
    join lateral (
      select n.state, n.as_of from token_states n
      where n.mint = f.mint and n.as_of >= f.as_of + ${span} * interval '1 millisecond' and n.as_of <= ${until}
      order by n.as_of limit 1
    ) nxt on nxt.as_of <= f.as_of + ${span + tolerance} * interval '1 millisecond'
    group by 1, 2, 3`);
  return result.rows.map((row) => ({ from: row.from_state, band: row.band, to: row.to_state, n: Number(row.n), since: row.since ? new Date(row.since).toISOString() : null }));
}

/** Sum of a metric over trending tokens for every snapshot in a window. */
export async function trendingSeries(since: Date) {
  const database = await db();
  const result = await database.execute<{ as_of: string; reserve: number; volume: number }>(sql`
    select s.as_of, sum(coalesce((s.metrics->>'reserveUsd')::float8, 0)) as reserve,
      sum(coalesce((s.metrics->'volume'->>'h24')::float8, 0)) as volume
    from token_states s where s.trending_rank is not null and s.as_of >= ${since}
    group by s.as_of order by s.as_of`);
  return result.rows.map((row) => ({ t: new Date(row.as_of).getTime(), reserve: Number(row.reserve), volume: Number(row.volume) }));
}

/**
 * Every move between classified states in a window with its confirmation: the token's next observation after the
 * move, up to `until`. See docs/METHODOLOGY.md#move-confirmation.
 */
export async function moveChecks(since: Date, until: Date, mints?: string[]): Promise<{ mint: string; from: State; to: State; at: string; check: MoveCheck; nextAt: string | null }[]> {
  if (mints?.length === 0) return [];
  const database = await db();
  const result = await database.execute<{ mint: string; from_state: State; to_state: State; as_of: string; next_state: State | null; next_at: string | null }>(sql`
    select tr.mint, tr.from_state, tr.to_state, tr.as_of, nxt.state as next_state, nxt.as_of as next_at from transitions tr
    left join lateral (
      select state, as_of from token_states s where s.mint = tr.mint and s.as_of > tr.as_of and s.as_of <= ${until} order by s.as_of limit 1
    ) nxt on true
    where tr.as_of > ${since} and tr.as_of <= ${until} and tr.from_state <> 'Unknown' and tr.to_state <> 'Unknown'
      ${mints ? sql`and tr.mint in (${sql.join(mints.map((mint) => sql`${mint}`), sql`, `)})` : sql``}`);
  return result.rows.map((row) => ({
    mint: row.mint, from: row.from_state, to: row.to_state, at: new Date(row.as_of).toISOString(), check: moveCheck(row.from_state, row.to_state, row.next_state),
    // The time of the first later observation: when the move was read again (an Unknown read leaves it pending).
    nextAt: row.next_at && row.next_state && row.next_state !== 'Unknown' ? new Date(row.next_at).toISOString() : null,
  }));
}

/** Totals for one classified move pair across the history, keeping the first reread rule. */
export async function movePairTally(until: Date, from: State, to: State): Promise<MoveTally & { since: string | null }> {
  const database = await db();
  const { rows: [row] } = await database.execute<{ held: number; reverted: number; onward: number; pending: number; since: string | null }>(sql`
    select min(tr.as_of) as since,
      count(*) filter (where nxt.state = tr.to_state)::int as held,
      count(*) filter (where nxt.state = tr.from_state)::int as reverted,
      count(*) filter (where nxt.state not in ('Unknown', tr.from_state, tr.to_state))::int as onward,
      count(*) filter (where nxt.state is null or nxt.state = 'Unknown')::int as pending
    from transitions tr
    left join lateral (
      select state from token_states s where s.mint = tr.mint and s.as_of > tr.as_of and s.as_of <= ${until}
      order by s.as_of limit 1
    ) nxt on true
    where tr.as_of > ${new Date(0)} and tr.as_of <= ${until}
      and tr.from_state = ${from} and tr.to_state = ${to} and tr.from_state <> 'Unknown' and tr.to_state <> 'Unknown'`);
  return { ...row, since: row.since ? new Date(row.since).toISOString() : null };
}

/**
 * Observations of each token after the start of its current run, up to `until`: the last move, or the first observation
 * when the token never moved. Same run as State Durability on Token Autopsy.
 */
export async function heldSince(mints: string[], until: Date): Promise<Map<string, { since: string; snapshots: number }>> {
  const database = await db();
  const map = new Map<string, { since: string; snapshots: number }>();
  for (let index = 0; index < mints.length; index += 500) {
    const chunk = mints.slice(index, index + 500);
    if (!chunk.length) continue;
    const list = sql.join(chunk.map((mint) => sql`${mint}`), sql`, `);
    // One pass over the tokens' observations instead of a count per token.
    const result = await database.execute<{ mint: string; since: string; later: number }>(sql`
      with obs as (select mint, as_of from token_states where mint in (${list}) and as_of <= ${until}),
      moved as (select mint, max(as_of) as last from transitions where mint in (${list}) and as_of <= ${until} group by mint),
      run as (select o.mint, coalesce(m.last, min(o.as_of)) as since from obs o left join moved m on m.mint = o.mint group by o.mint, m.last)
      select run.mint, run.since, (count(*) filter (where obs.as_of > run.since))::int as later
      from run join obs on obs.mint = run.mint group by run.mint, run.since`);
    for (const row of result.rows) map.set(row.mint, { since: new Date(row.since).toISOString(), snapshots: Number(row.later) });
  }
  return map;
}
