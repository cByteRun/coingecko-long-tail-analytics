/**
 * One-time import of the Postgres history into the JSON snapshot store.
 *
 *   PGLITE_DIR=<copy of data/pglite> STORE_DIR=<new directory> node scripts/import-postgres.ts [--keep-all]
 *   DATABASE_URL=<hosted Postgres> STORE_DIR=<new directory> node scripts/import-postgres.ts
 *
 * Reads only. Copy data/pglite while no server has it open. The store directory must not hold a store yet. Every snapshot
 * enters the timeline; the ones `history` in shared/methodology.ts keeps are written in full (`--keep-all`: all of them).
 */
import { PGlite } from '@electric-sql/pglite';
import pg from 'pg';
import { methodology as m } from '../shared/methodology.ts';
import { manifestPath, manifestStamp, replaceFile, storeDir, writeStored } from '../server/storage/files.ts';
import {
  emptyManifest, keptSnapshots, pack, shardOf, shards, tokenColumns, transitionMetrics,
  type HistoryShard, type SnapshotPayload, type StoredInfo, type StoredMove, type StoredState, type StoredToken,
} from '../server/storage/format.ts';
import { keptHistory, timelineEntry, writeSnapshot, type Kept } from '../server/storage/store.ts';
import { Timeline } from '../server/storage/timeline.ts';

const url = process.env.DATABASE_URL?.trim();
const directory = process.env.PGLITE_DIR?.trim();
if (!url && !directory) throw new Error('Set PGLITE_DIR to a stopped database copy, or DATABASE_URL.');
if (!process.env.STORE_DIR?.trim()) throw new Error('Set STORE_DIR to the directory of the new store.');
if (manifestStamp()) throw new Error(`${storeDir()} already holds a store. Import into a new directory.`);
const keepAll = process.argv.includes('--keep-all');

const pool = url ? new pg.Pool({ connectionString: url, max: 1, ssl: url.includes('localhost') ? undefined : { rejectUnauthorized: true } }) : null;
const local = pool ? null : new PGlite(directory!);
async function query<T>(text: string, values: unknown[] = []): Promise<T[]> {
  return (pool ? (await pool.query(text, values)).rows : (await local!.query(text, values)).rows) as T[];
}
const iso = (value: string | Date) => new Date(value).toISOString();

const manifest = emptyManifest();
const taken = (await query<{ id: number; as_of: string; source: string; payload: SnapshotPayload }>('select id, as_of, source, payload from snapshots order by as_of, id'));
const withRows = new Set((await query<{ id: number }>('select distinct snapshot_id as id from token_states')).map(({ id }) => id));
const oldest = Date.parse(iso(taken.at(-1)!.as_of)) - m.history.days * 86400000;
const list = taken.filter((row) => withRows.has(row.id) && Date.parse(iso(row.as_of)) >= oldest).map((row) => ({ ...row, asOf: iso(row.as_of) }));
const ids = keepAll ? new Set(list.map(({ id }) => id)) : keptSnapshots(list);
manifest.taken = taken.length;
manifest.lastId = Math.max(...taken.map(({ id }) => id));

type Move = { id: number; mint: string; as_of: string; from_state: StoredMove['from']; to_state: StoredMove['to']; reason: string };
const line = new Timeline();
for (const { id, asOf, source, payload } of list) {
  const rows = await query<StoredState>(`select mint, state, score, trending_rank as "trendingRank", signals, metrics, code, why
    from token_states where snapshot_id = $1 order by id`, [id]);
  const moves = await query<Move>('select id, mint, from_state, to_state from transitions where as_of = $1 order by id', [asOf]);
  const known = new Set(rows.map((row) => row.mint));
  const snapshot = { asOf: new Date(asOf), source, payload, rows };
  line.add(timelineEntry(id, snapshot), rows.map(({ mint, state, metrics }) => ({ mint, state, reserve: metrics.reserveUsd })),
    moves.filter((move) => known.has(move.mint)).map((move) => ({ mint: move.mint, from: move.from_state, to: move.to_state })));
  if (ids.has(id)) manifest.snapshots.push(await writeSnapshot(id, snapshot));
}
manifest.files.timeline = await writeStored('timeline', line);
console.log(`Timeline: ${line.snapshots.length} snapshots, ${line.tokens.size} tokens, ${line.moves().length} moves. Stored in full: ${ids.size} snapshots.`);

const tokens = await query<Omit<StoredToken, 'poolCreatedAt' | 'firstSeenAt'> & { created: string | null; seen: string; info_at: string | null; info: StoredInfo['info'] }>(
  'select mint, pool, symbol, name, image, dex, launchpad, sector, sources, pool_created_at as created, first_seen_at as seen, info_at, info from tokens order by first_seen_at, mint');
const observed = tokens.filter((token) => line.tokens.has(token.mint));
manifest.files.tokens = await writeStored('tokens', pack<StoredToken>(observed.map((token) => ({
  ...token, poolCreatedAt: token.created ? iso(token.created) : null, firstSeenAt: iso(token.seen),
})), tokenColumns));
manifest.files.info = await writeStored('info', Object.fromEntries(observed.filter((token) => token.info_at)
  .map((token) => [token.mint, { at: iso(token.info_at!), info: token.info } satisfies StoredInfo])));

// Histories, a few shards at a time: the database holds more readings than fit in memory at once.
const kept: Kept = { oldest: new Date(oldest).toISOString(), times: new Set(list.filter(({ id }) => ids.has(id)).map(({ asOf }) => asOf)) };
const byShard = Map.groupBy(line.tokens.keys(), shardOf);
const days = new Map<string, StoredMove[]>();
const order = new Map<StoredMove, number>();
for (let shard = 0; shard < shards; shard++) {
  const mints = byShard.get(shard);
  if (!mints) continue;
  const readings = Map.groupBy((await query<{ mint: string; as_of: string } & Omit<HistoryShard[string]['readings'][number], 'at'>>(
    'select mint, as_of, state, score, code, metrics from token_states where mint = any($1) order by mint, as_of', [mints]))
    .map(({ as_of, ...row }) => ({ ...row, at: iso(as_of) })), (row) => row.mint);
  const moves = Map.groupBy(await query<Move>('select id, mint, as_of, from_state, to_state, reason from transitions where mint = any($1) order by as_of', [mints]), (row) => row.mint);
  const file: HistoryShard = {};
  for (const mint of mints) {
    const rows = (readings.get(mint) ?? []).map(({ at, state, score, code, metrics }) => ({ at, state, score, code, metrics }));
    const stored = (moves.get(mint) ?? []).flatMap((move): StoredMove[] => {
      const at = iso(move.as_of);
      const index = rows.findIndex((row) => row.at === at);
      if (index < 0) return [];
      const [before, now] = [rows[index - 1], rows[index]];
      const saved: StoredMove = { mint, at, from: move.from_state, to: move.to_state, reason: move.reason,
        before: before ? { at: before.at, metrics: transitionMetrics(before.metrics), score: before.score } : null,
        now: { metrics: transitionMetrics(now.metrics), score: now.score } };
      order.set(saved, move.id);
      return [saved];
    });
    const token = keptHistory(rows, stored, kept);
    if (!token) continue;
    file[mint] = token;
    for (const move of token.moves) {
      const day = move.at.slice(0, 10);
      if (!days.has(day)) days.set(day, []);
      days.get(day)!.push(move);
    }
  }
  manifest.history[shard] = await writeStored(`history/${String(shard).padStart(2, '0')}`, file);
}
for (const [day, moves] of days) manifest.moves[day] = await writeStored(`moves/${day}`, moves.sort((a, b) => order.get(a)! - order.get(b)!));

const reports = await query<{ id: string; as_of: string; payload: unknown }>('select id, as_of, payload from reports order by as_of');
manifest.files.reports = await writeStored('reports', reports.map((row) => ({ id: row.id, asOf: iso(row.as_of), payload: row.payload })));
for (const row of await query<{ mint: string; move_at: string; read_at: string; trades: unknown; pools: unknown }>('select mint, move_at, read_at, trades, pools from event_evidence')) {
  const moveAt = iso(row.move_at);
  if (moveAt < kept.oldest) continue;
  manifest.evidence[`${row.mint}|${moveAt}`] = await writeStored(`evidence/${row.mint}-${Date.parse(moveAt)}`,
    { mint: row.mint, moveAt, readAt: iso(row.read_at), trades: row.trades, pools: row.pools });
}
manifest.version = 1;
manifest.writtenAt = new Date().toISOString();
await replaceFile(manifestPath(), `${JSON.stringify(manifest, null, 1)}\n`);
console.log(`Imported ${observed.length} tokens, ${reports.length} editions and ${Object.keys(manifest.evidence).length} evidence reads into ${storeDir()}.`);
await pool?.end();
await local?.close();
