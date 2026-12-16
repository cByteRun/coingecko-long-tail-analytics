import { index, integer, jsonb, pgSequence, pgTable, serial, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import type { Candle, Metrics, Source, Trade } from '../../shared/types.ts';
import type { StoredSignals } from './signal-storage.ts';

export const tokens = pgTable('tokens', {
  mint: text('mint').primaryKey(),
  pool: text('pool').notNull(),
  symbol: text('symbol').notNull(),
  name: text('name').notNull(),
  image: text('image'),
  dex: text('dex').notNull(),
  launchpad: text('launchpad').notNull(),
  sector: text('sector').notNull().default('Unclassified'),
  infoAt: timestamp('info_at', { withTimezone: true }),
  info: jsonb('info').$type<Record<string, unknown>>(),
  poolCreatedAt: timestamp('pool_created_at', { withTimezone: true }),
  firstSeenAt: timestamp('first_seen_at', { withTimezone: true }).notNull(),
  sources: jsonb('sources').$type<Source[]>().notNull(),
});

export const snapshots = pgTable('snapshots', {
  id: serial('id').primaryKey(),
  asOf: timestamp('as_of', { withTimezone: true }).notNull(),
  source: text('source').notNull(),
  /** `methodology`: the version that classified this snapshot; absent on snapshots taken before it was recorded. */
  payload: jsonb('payload').$type<{ trending: string[]; requests: number; errors: string[]; methodology?: string; goldenReads?: number }>().notNull(),
}, (table) => [index('snapshots_as_of').on(table.asOf)]);

export const tokenStates = pgTable('token_states', {
  id: serial('id').primaryKey(),
  snapshotId: integer('snapshot_id').notNull(),
  mint: text('mint').notNull(),
  asOf: timestamp('as_of', { withTimezone: true }).notNull(),
  state: text('state').notNull(),
  score: integer('score').notNull(),
  trendingRank: integer('trending_rank'),
  signals: jsonb('signals').$type<StoredSignals>().notNull(),
  metrics: jsonb('metrics').$type<Metrics>().notNull(),
  code: text('code'),
  why: text('why').notNull(),
}, (table) => [index('token_states_snapshot').on(table.snapshotId), index('token_states_mint').on(table.mint, table.asOf), index('token_states_as_of').on(table.asOf)]);

export const transitions = pgTable('transitions', {
  id: serial('id').primaryKey(),
  mint: text('mint').notNull(),
  asOf: timestamp('as_of', { withTimezone: true }).notNull(),
  fromState: text('from_state').notNull(),
  toState: text('to_state').notNull(),
  reason: text('reason').notNull(),
}, (table) => [index('transitions_as_of').on(table.asOf), index('transitions_mint').on(table.mint)]);

/**
 * Evidence read from CoinGecko for one lifecycle move and kept with it: the trade sample and hourly volume of the token's
 * pools, as first read after the move from a finding that names it. Snapshots stay the base for every move; this keeps
 * the costlier reads for the moves readers open, so an older finding still shows them with their own read time.
 */
export const eventEvidence = pgTable('event_evidence', {
  id: serial('id').primaryKey(),
  mint: text('mint').notNull(),
  moveAt: timestamp('move_at', { withTimezone: true }).notNull(),
  readAt: timestamp('read_at', { withTimezone: true }).notNull(),
  trades: jsonb('trades').$type<Trade[]>().notNull(),
  pools: jsonb('pools').$type<{ pool: string; dex: string; main: boolean; reserveUsd: number | null; candles: Candle[] }[]>().notNull(),
}, (table) => [uniqueIndex('event_evidence_move').on(table.mint, table.moveAt)]);

export const reports = pgTable('reports', {
  id: uuid('id').primaryKey(),
  asOf: timestamp('as_of', { withTimezone: true }).notNull(),
  payload: jsonb('payload').notNull(),
});

/** Moved by every write that changes what screens show; each server instance drops its read caches when it moves. */
export const dataVersion = pgSequence('data_version');
