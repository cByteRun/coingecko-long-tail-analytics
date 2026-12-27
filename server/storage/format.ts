import type { Candle, Metrics, Source, State, Trade } from '../../shared/types.ts';
import { methodology as m } from '../../shared/methodology.ts';
import type { TransitionMetrics } from '../copy/narratives.ts';
import type { FileRef } from './files.ts';
import type { StoredSignals } from './signals.ts';

/** What each file of the snapshot store holds. docs/ARCHITECTURE.md#storage lists the files and who reads them. */
export const storeFormat = 1;
export const shards = 64;

export interface SnapshotPayload { trending: string[]; requests: number; errors: string[]; methodology?: string; goldenReads?: number }

/** A token as last observed. `info` (CoinGecko token info) lives in its own file, since only Token Autopsy reads it. */
export interface StoredToken {
  mint: string; pool: string; symbol: string; name: string; image: string | null; dex: string; launchpad: string; sector: string;
  poolCreatedAt: string | null; firstSeenAt: string; sources: Source[];
}
export interface StoredInfo { at: string; info: Record<string, unknown> | null }

/** One token in one snapshot. */
export interface StoredState {
  mint: string; state: State; score: number; trendingRank: number | null; signals: StoredSignals; metrics: Metrics; code: string | null; why: string;
}
export interface StoredSnapshot { id: number; asOf: string; source: string; payload: SnapshotPayload; rows: StoredState[] }

/** A move with the metrics on both sides of it, kept with the move so it reads the same after older snapshots are thinned. */
export interface StoredMove {
  mint: string; at: string; from: State; to: State; reason: string;
  before: { at: string; metrics: TransitionMetrics; score: number } | null;
  now: { metrics: TransitionMetrics; score: number } | null;
}

export interface StoredReading { at: string; state: State; score: number; code: string | null; metrics: Metrics }
/** One shard of `history/`: the full readings and moves of its tokens, oldest first. */
export type HistoryShard = Record<string, { readings: StoredReading[]; moves: StoredMove[] }>;

export interface StoredEvidence {
  mint: string; moveAt: string; readAt: string; trades: Trade[];
  pools: { pool: string; dex: string; main: boolean; reserveUsd: number | null; candles: Candle[] }[];
}
export interface StoredReport { id: string; asOf: string; payload: unknown }

export interface SnapshotEntry extends FileRef { id: number; asOf: string; source: string; tokens: number }
export interface Manifest {
  format: number;
  /** Moved by every write; screens drop their caches when it moves. */
  version: number;
  writtenAt: string | null;
  /** Highest snapshot ID given out, and how many snapshots were ever taken. */
  lastId: number;
  taken: number;
  /** Snapshots stored in full, oldest first. */
  snapshots: SnapshotEntry[];
  files: { tokens: FileRef | null; info: FileRef | null; timeline: FileRef | null; reports: FileRef | null };
  /** Shard number → file. */
  history: Record<string, FileRef>;
  /** UTC day → file. */
  moves: Record<string, FileRef>;
  /** `<mint>|<move time>` → file. */
  evidence: Record<string, FileRef>;
}
export const emptyManifest = (): Manifest => ({
  format: storeFormat, version: 0, writtenAt: null, lastId: 0, taken: 0, snapshots: [],
  files: { tokens: null, info: null, timeline: null, reports: null }, history: {}, moves: {}, evidence: {},
});
export const manifestFiles = (manifest: Manifest): FileRef[] => [
  ...manifest.snapshots, ...Object.values(manifest.files).filter((ref): ref is FileRef => !!ref),
  ...Object.values(manifest.history), ...Object.values(manifest.moves), ...Object.values(manifest.evidence),
];

/** Rows as one list of columns and arrays of values: a third smaller than repeated keys, and faster to parse. */
export function pack<T extends object>(rows: T[], columns: (keyof T & string)[]) {
  return { columns, rows: rows.map((row) => columns.map((column) => row[column] ?? null)) };
}
export function unpack<T extends object>({ columns, rows }: { columns: string[]; rows: unknown[][] }): T[] {
  return rows.map((row) => Object.fromEntries(columns.map((column, index) => [column, row[index]])) as T);
}
export const tokenColumns: (keyof StoredToken)[] = ['mint', 'pool', 'symbol', 'name', 'image', 'dex', 'launchpad', 'sector', 'poolCreatedAt', 'firstSeenAt', 'sources'];
export const stateColumns: (keyof StoredState)[] = ['mint', 'state', 'score', 'trendingRank', 'signals', 'metrics', 'code', 'why'];

/** Stable shard of a mint (FNV-1a). Changing it needs a new `storeFormat`. */
export function shardOf(mint: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < mint.length; index++) hash = Math.imul(hash ^ mint.charCodeAt(index), 0x01000193) >>> 0;
  return hash % shards;
}

export const transitionMetrics = (metrics: Metrics): TransitionMetrics => ({
  reserveUsd: metrics.reserveUsd ?? null, marketCapUsd: metrics.marketCapUsd ?? null, fdvUsd: metrics.fdvUsd ?? null,
  volume: { h6: metrics.volume?.h6 ?? null, h24: metrics.volume?.h24 ?? null },
  trades: { h24: metrics.trades?.h24 ?? null },
  wallets: { h6: metrics.wallets?.h6 ?? null, h24: metrics.wallets?.h24 ?? null },
});

const hour = 3600000;
/**
 * Which snapshots stay in full, docs/METHODOLOGY.md `history`: every one in the last `hotHours`; then the newest of each
 * `slotHours` slot of the UTC day for `slotDays`, so an older snapshot still has one about 6h and 24h before it; then
 * the newest of each UTC day, up to `days`. The window ends at the newest snapshot, so an outage thins nothing.
 */
export function keptSnapshots(list: { id: number; asOf: string }[], rule = m.history): Set<number> {
  const kept = new Set<number>();
  const latest = Math.max(...list.map((item) => Date.parse(item.asOf)));
  const slots = new Map<string, { id: number; at: number }>();
  for (const item of list) {
    const at = Date.parse(item.asOf);
    const age = latest - at;
    if (age > rule.days * 24 * hour) continue;
    const size = (age <= rule.slotDays * 24 * hour ? rule.slotHours : 24) * hour;
    const slot = Math.floor(at / size);
    // A slot that reaches into the hot window is not complete yet.
    if ((slot + 1) * size > latest - rule.hotHours * hour) { kept.add(item.id); continue; }
    const key = `${size}|${slot}`;
    const best = slots.get(key);
    if (!best || at > best.at || (at === best.at && item.id > best.id)) slots.set(key, { id: item.id, at });
  }
  for (const { id } of slots.values()) kept.add(id);
  return kept;
}
