import { index, integer, jsonb, pgTable, serial, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import type { Metrics, Signal, Source } from '../../shared/types.ts';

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
  payload: jsonb('payload').$type<{ trending: string[]; requests: number; errors: string[] }>().notNull(),
}, (table) => [index('snapshots_as_of').on(table.asOf)]);

export const tokenStates = pgTable('token_states', {
  id: serial('id').primaryKey(),
  snapshotId: integer('snapshot_id').notNull(),
  mint: text('mint').notNull(),
  asOf: timestamp('as_of', { withTimezone: true }).notNull(),
  state: text('state').notNull(),
  score: integer('score').notNull(),
  trendingRank: integer('trending_rank'),
  signals: jsonb('signals').$type<Signal[]>().notNull(),
  metrics: jsonb('metrics').$type<Metrics>().notNull(),
  code: text('code'),
  why: text('why').notNull(),
}, (table) => [index('token_states_snapshot').on(table.snapshotId), index('token_states_mint').on(table.mint, table.asOf)]);

export const transitions = pgTable('transitions', {
  id: serial('id').primaryKey(),
  mint: text('mint').notNull(),
  asOf: timestamp('as_of', { withTimezone: true }).notNull(),
  fromState: text('from_state').notNull(),
  toState: text('to_state').notNull(),
  reason: text('reason').notNull(),
}, (table) => [index('transitions_as_of').on(table.asOf), index('transitions_mint').on(table.mint)]);

export const reports = pgTable('reports', {
  id: uuid('id').primaryKey(),
  asOf: timestamp('as_of', { withTimezone: true }).notNull(),
  payload: jsonb('payload').notNull(),
});
