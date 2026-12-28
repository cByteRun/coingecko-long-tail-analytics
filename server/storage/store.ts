import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { methodology as m } from '../../shared/methodology.ts';
import type { FileRef } from './files.ts';
import { convertStored, lockStore, manifestPath, manifestStamp, readStored, replaceFile, storeDir, storeWritable, StoreUnavailable, sweep, writeStored } from './files.ts';
import {
  emptyManifest, keptSnapshots, manifestFiles, readableFormats, shardOf, storeFormat, transitionMetrics,
  type HistoryShard, type Manifest, type SnapshotPayload, type StoredEvidence, type StoredInfo, type StoredMove, type StoredReport,
  type StoredSnapshot, type StoredState, type StoredToken,
} from './format.ts';
import { Timeline } from './timeline.ts';

/** Reads and writes of the snapshot store. Screens use the questions in server/store.ts, not these files. */

let current: { stamp: string; manifest: Promise<Manifest> } | null = null;

/** The manifest, read again when the file on disk changed. Locally a missing store is an empty one; hosted it is an error. */
export async function readManifest(): Promise<Manifest> {
  const stamp = manifestStamp();
  if (!stamp) {
    if (!storeWritable()) throw new StoreUnavailable('This deployment has no snapshot store. Run `pnpm store:pull` before the build.');
    return emptyManifest();
  }
  if (current?.stamp !== stamp) {
    const manifest = readFile(manifestPath(), 'utf8').then((body) => {
      const value = JSON.parse(body) as Manifest;
      if (!readableFormats.includes(value.format)) throw new StoreUnavailable(`The snapshot store has format ${value.format}; this version reads ${readableFormats.join(' and ')}.`);
      return value;
    }).catch((error) => {
      if (current?.stamp === stamp) current = null;
      throw error instanceof StoreUnavailable ? error : new StoreUnavailable('Cannot read the snapshot store manifest.', error);
    });
    current = { stamp, manifest };
  }
  return current.manifest;
}

const readTokens = (ref: FileRef | null): Promise<Map<string, StoredToken>> => ref
  ? readStored('tokens', ref, (value: StoredToken[]) => new Map(value.map((token) => [token.mint, token]))) : Promise.resolve(new Map());
const readInfo = (ref: FileRef | null): Promise<Record<string, StoredInfo>> => (ref ? readStored('info', ref) : Promise.resolve({}));
const readTimeline = (ref: FileRef | null): Promise<Timeline> => (ref ? readStored('timeline', ref, (value) => Timeline.read(value)) : Promise.resolve(new Timeline()));
const readReports = (ref: FileRef | null): Promise<StoredReport[]> => (ref ? readStored('reports', ref) : Promise.resolve([]));
const readShard = (ref: FileRef | undefined): Promise<HistoryShard> => (ref ? readStored('history', ref) : Promise.resolve({}));
const readMoves = (ref: FileRef | undefined): Promise<StoredMove[]> => (ref ? readStored('moves', ref) : Promise.resolve([]));

export const tokens = async () => readTokens((await readManifest()).files.tokens);
export const timeline = async () => readTimeline((await readManifest()).files.timeline);
export const reports = async () => readReports((await readManifest()).files.reports);
/** CoinGecko info by mint, for every token it was asked about. */
export const infoRead = async () => readInfo((await readManifest()).files.info);
export async function tokenInfo(mint: string): Promise<StoredInfo | null> {
  return (await infoRead())[mint] ?? null;
}
export async function snapshot(id: number): Promise<StoredSnapshot | null> {
  const ref = (await readManifest()).snapshots.find((entry) => entry.id === id);
  return ref ? readStored('snapshots', ref) : null;
}
export async function history(mint: string) {
  return (await readShard((await readManifest()).history[shardOf(mint)]))[mint] ?? { readings: [], moves: [] };
}
/** Moves of one UTC day (`YYYY-MM-DD`), oldest first. */
export const movesOn = async (day: string) => readMoves((await readManifest()).moves[day]);
export async function evidence(mint: string, moveAt: string): Promise<StoredEvidence | null> {
  const ref = (await readManifest()).evidence[`${mint}|${moveAt}`];
  return ref ? readStored('evidence', ref) : null;
}

export interface NewSnapshot {
  id?: number; asOf: Date; source: string; payload: SnapshotPayload; rows: StoredState[];
  moves: { mint: string; from: StoredMove['from']; to: StoredMove['to']; reason: string }[];
}

/** One write in progress: it changes copies, and `save` publishes them together through a new manifest. */
export class Draft {
  readonly manifest: Manifest;
  private dirty: { tokens?: Map<string, StoredToken>; info?: Record<string, StoredInfo>; timeline?: Timeline; reports?: StoredReport[] } = {};

  constructor(manifest: Manifest) { this.manifest = structuredClone(manifest); }

  async tokens() { return this.dirty.tokens ??= new Map(await readTokens(this.manifest.files.tokens)); }
  async info() { return this.dirty.info ??= { ...await readInfo(this.manifest.files.info) }; }
  async timeline() { return this.dirty.timeline ??= (await readTimeline(this.manifest.files.timeline)).copy(); }
  async reports() { return this.dirty.reports ??= [...await readReports(this.manifest.files.reports)]; }

  /** Add a snapshot with its moves to every file that answers for it, then thin the history. */
  async addSnapshot(next: NewSnapshot): Promise<number> {
    const id = next.id ?? this.manifest.lastId + 1;
    const asOf = next.asOf.toISOString();
    const known = new Set(next.rows.map((row) => row.mint));
    const moves = next.moves.filter((move) => known.has(move.mint));
    (await this.timeline()).add(timelineEntry(id, next), next.rows.map(({ mint, state, metrics }) => ({ mint, state, reserve: metrics.reserveUsd })), moves);
    this.manifest.snapshots.push(await writeSnapshot(id, next));
    this.manifest.lastId = Math.max(this.manifest.lastId, id);
    this.manifest.taken++;

    const kept = await this.thin();
    const rowsBy = group(next.rows);
    const movesBy = group(moves);
    const dayMoves: StoredMove[] = [];
    // Every shard is read: the snapshot adds readings to most of them and thinning removes readings from all.
    for (const shard of new Set([...Object.keys(this.manifest.history).map(Number), ...rowsBy.keys()])) {
      const tokens = await readShard(this.manifest.history[shard]);
      const changed: HistoryShard = {};
      const added = new Map((rowsBy.get(shard) ?? []).map((row) => [row.mint, row]));
      const moved = new Map((movesBy.get(shard) ?? []).map((move) => [move.mint, move]));
      for (const mint of new Set([...Object.keys(tokens), ...added.keys()])) {
        const before = tokens[mint] ?? { readings: [], moves: [] };
        const row = added.get(mint);
        const move = moved.get(mint);
        const readings = [...before.readings];
        const list = [...before.moves];
        if (move) {
          const last = readings.at(-1);
          const stored: StoredMove = {
            mint, at: asOf, from: move.from, to: move.to, reason: move.reason,
            before: last ? { at: last.at, metrics: transitionMetrics(last.metrics), score: last.score } : null,
            now: { metrics: transitionMetrics(row!.metrics), score: row!.score },
          };
          list.push(stored);
          dayMoves.push(stored);
        }
        if (row) readings.push({ at: asOf, state: row.state, score: row.score, code: row.code, metrics: row.metrics });
        const token = keptHistory(readings, list, kept);
        if (token) changed[mint] = token;
      }
      await this.putShard(shard, changed);
    }
    if (dayMoves.length) {
      // In the order the snapshot listed its tokens: trending first, so moves of one snapshot read in rank order.
      const order = new Map(moves.map((move, index) => [move.mint, index]));
      dayMoves.sort((a, b) => order.get(a.mint)! - order.get(b.mint)!);
      const day = asOf.slice(0, 10);
      this.manifest.moves[day] = await writeStored(`moves/${day}`, [...await readMoves(this.manifest.moves[day]), ...dayMoves]);
    }
    return id;
  }

  async putShard(shard: number, value: HistoryShard) {
    if (Object.keys(value).length) this.manifest.history[shard] = await writeStored(`history/${String(shard).padStart(2, '0')}`, value);
    else delete this.manifest.history[shard];
  }

  /** Apply `history` in shared/methodology.ts to the snapshots, the timeline, the moves and the tokens. */
  async thin(): Promise<Kept> {
    const { snapshots } = this.manifest;
    const ids = keptSnapshots(snapshots);
    this.manifest.snapshots = snapshots.filter((entry) => ids.has(entry.id));
    const oldest = Date.parse(snapshots.at(-1)!.asOf) - m.history.days * 86400000;
    const gone = (await this.timeline()).prune(oldest);
    if (gone.length) {
      const [tokens, info] = [await this.tokens(), await this.info()];
      for (const mint of gone) { tokens.delete(mint); delete info[mint]; }
    }
    const cut = new Date(oldest).toISOString();
    for (const day of Object.keys(this.manifest.moves)) if (day < cut.slice(0, 10)) delete this.manifest.moves[day];
    for (const key of Object.keys(this.manifest.evidence)) if (key.split('|')[1] < cut) delete this.manifest.evidence[key];
    return { oldest: cut, times: new Set(this.manifest.snapshots.map((entry) => entry.asOf)) };
  }

  async save() {
    const { tokens, info, timeline, reports } = this.dirty;
    const { files } = this.manifest;
    if (tokens) files.tokens = await writeStored('tokens', [...tokens.values()]);
    if (info) files.info = await writeStored('info', info);
    if (timeline) files.timeline = await writeStored('timeline', timeline);
    if (reports) files.reports = await writeStored('reports', reports);
    if (this.manifest.format !== storeFormat) {
      for (const ref of manifestFiles(this.manifest)) if (ref.file.endsWith('.json.gz')) Object.assign(ref, await convertStored(ref));
      this.manifest.format = storeFormat;
    }
    this.manifest.version++;
    this.manifest.writtenAt = new Date().toISOString();
    await replaceFile(manifestPath(), `${JSON.stringify(this.manifest, null, 1)}\n`);
    await sweep(new Set(manifestFiles(this.manifest).map((ref) => ref.file)));
  }
}

export interface Kept { oldest: string; times: Set<string> }
/** A token's readings from the kept snapshots, always with its last one: the next snapshot classifies against it. */
export function keptHistory(readings: HistoryShard[string]['readings'], moves: StoredMove[], kept: Kept): HistoryShard[string] | null {
  const last = readings.at(-1);
  if (!last || last.at < kept.oldest) return null;
  return { readings: readings.filter((reading) => reading === last || kept.times.has(reading.at)), moves: moves.filter((move) => move.at >= kept.oldest) };
}

export function timelineEntry(id: number, { asOf, payload, rows }: Pick<NewSnapshot, 'asOf' | 'payload' | 'rows'>) {
  const trending = rows.filter((row) => row.trendingRank != null);
  const sum = (read: (row: StoredState) => number | null | undefined) => trending.reduce((total, row) => total + (read(row) ?? 0), 0);
  return {
    id, at: asOf.getTime(), methodology: payload.methodology ?? null,
    trending: trending.length ? { reserve: sum((row) => row.metrics.reserveUsd), volume: sum((row) => row.metrics.volume?.h24) } : null,
  };
}
export async function writeSnapshot(id: number, { asOf, source, payload, rows }: Pick<NewSnapshot, 'asOf' | 'source' | 'payload' | 'rows'>) {
  const at = asOf.toISOString();
  const ref = await writeStored(`snapshots/${at.slice(0, 16).replace(':', '')}Z-${id}`, { id, asOf: at, source, payload, rows });
  return { id, asOf: at, source, tokens: rows.length, ...ref };
}
function group<T extends { mint: string }>(rows: T[]) {
  const shards = new Map<number, T[]>();
  for (const row of rows) {
    const shard = shardOf(row.mint);
    const list = shards.get(shard);
    if (list) list.push(row); else shards.set(shard, [row]);
  }
  return shards;
}

let writing: Promise<unknown> = Promise.resolve();
/** Change the store. Writes queue in this process and hold the store's lock against another one. */
export function writeStore<T>(change: (draft: Draft) => Promise<T>): Promise<T> {
  const run = writing.then(async () => {
    if (!storeWritable()) throw new StoreUnavailable('A hosted deployment does not write its snapshot store.');
    const release = lockStore();
    try {
      const draft = new Draft(await readManifest());
      const result = await change(draft);
      await draft.save();
      return result;
    } finally {
      release();
    }
  });
  writing = run.catch(() => undefined);
  return run;
}

/** Path of a store file, for scripts that check or copy the store. */
export const storePath = (ref: FileRef) => join(storeDir(), ref.file);
