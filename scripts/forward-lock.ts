/**
 * Forward test, step 1: lock the states of the latest snapshot before their outcome exists.
 *
 *   PGLITE_DIR=<copy of data/pglite> node scripts/forward-lock.ts [--max-age 60]
 *
 * Writes validation/forward/locks/<id>.json with every classified token of the snapshot, and appends the file's
 * SHA-256 to validation/forward/ledger.csv. Commit and push both at once: the push time is the public proof that the
 * lock existed before its grade. The rules are in docs/VALIDATION_FORWARD.md#forward-test and were written before the first lock.
 */
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { sql } from 'drizzle-orm';
import { methodology } from '../shared/methodology.ts';
import type { Metrics, State } from '../shared/types.ts';
import { db } from '../server/db/client.ts';
import { forwardDir, type Lock } from '../server/forward.ts';
import { flowsOf, flowWindowOk } from '../server/lifecycle/liquidity.ts';
import { rowsOf, snapshotNear } from '../server/store.ts';

/** Version of the forward-test rules in docs/VALIDATION.md. A new version starts new locks; old locks keep theirs. */
export const forwardRules = 'F3';

const arg = (name: string) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : undefined; };
const maxAgeMinutes = Number(arg('max-age') ?? 60);

const database = await db();
const [snapshot] = (await database.execute<{ id: number; as_of: string }>(sql`
  select id, as_of from snapshots s where exists (select 1 from token_states t where t.snapshot_id = s.id) order by as_of desc limit 1`)).rows;
if (!snapshot) throw new Error('No snapshot to lock.');
const asOf = new Date(snapshot.as_of);
const age = (Date.now() - asOf.getTime()) / 60000;
// A lock made long after its snapshot could already know part of the outcome.
if (age > maxAgeMinutes) throw new Error(`The latest snapshot is ${Math.round(age)} minutes old, more than ${maxAgeMinutes}. Take a snapshot first.`);

const rows = (await database.execute<{
  mint: string; pool: string; symbol: string; pool_created_at: string | null; trending_rank: number | null;
  state: State; code: string | null; score: number; metrics: Metrics;
}>(sql`
  select s.mint, t.pool, t.symbol, t.pool_created_at, s.trending_rank, s.state, s.code, s.score, s.metrics
  from token_states s join tokens t using (mint) where s.snapshot_id = ${snapshot.id} and s.state <> 'Unknown' order by s.mint`)).rows;

// Rules F2: the Liquidity Flow each token showed at the lock, read the way Token Screener reads it.
const flowAt = await snapshotNear(new Date(asOf.getTime() - methodology.liquidityFlow.hours * 3600000), asOf,
  (methodology.liquidityFlow.hours - methodology.liquidityFlow.toleranceHours) * 3600000);
const flowBefore = flowAt && flowWindowOk(asOf, flowAt.asOf) ? { asOf: flowAt.asOf, rows: await rowsOf(flowAt.id) } : null;
const flows = flowsOf(await rowsOf(snapshot.id, asOf), flowBefore, asOf);

const id = asOf.toISOString().slice(0, 16).replace(':', '') + 'Z';
const lock: Lock = {
  id, snapshotAsOf: asOf.toISOString(), lockedAt: new Date().toISOString(), methodology: methodology.version, rules: forwardRules,
  tokens: rows.map((row) => ({
    mint: row.mint, pool: row.pool, symbol: row.symbol, trending: row.trending_rank != null,
    poolCreatedAt: row.pool_created_at ? new Date(row.pool_created_at).toISOString() : null,
    state: row.state, code: row.code ?? '', score: row.score, metrics: row.metrics,
    flow: (({ level, change, lp, hours }) => ({ level, change, lp, hours }))(flows.get(row.mint) ?? { level: 'Unknown' as const, change: null, lp: null, hours: null }),
  })),
};

mkdirSync(`${forwardDir}locks`, { recursive: true });
const file = `${forwardDir}locks/${id}.json`;
if (existsSync(file)) throw new Error(`Lock ${id} exists. A lock is never rewritten.`);
const body = JSON.stringify(lock) + '\n';
writeFileSync(file, body);
const hash = createHash('sha256').update(body).digest('hex');
const ledger = `${forwardDir}ledger.csv`;
if (!existsSync(ledger)) writeFileSync(ledger, 'lock,snapshot_as_of,locked_at,methodology,rules,tokens,sha256\n');
appendFileSync(ledger, [id, lock.snapshotAsOf, lock.lockedAt, lock.methodology, lock.rules, lock.tokens.length, hash].join(',') + '\n');

const by = new Map<string, number>();
for (const token of lock.tokens) by.set(token.state, (by.get(token.state) ?? 0) + 1);
console.log(`Locked ${lock.tokens.length} classified tokens of the ${lock.snapshotAsOf} snapshot (${Math.round(age)} min old), ${methodology.version}, rules ${forwardRules}.`);
console.log([...by].map(([state, n]) => `${state} ${n}`).join(', '));
const byFlow = new Map<string, number>();
for (const token of lock.tokens) byFlow.set(token.flow!.level, (byFlow.get(token.flow!.level) ?? 0) + 1);
console.log(`Liquidity Flow against ${flowBefore ? flowBefore.asOf.toISOString() : 'no snapshot in the window'}: ${[...byFlow].map(([level, n]) => `${level} ${n}`).join(', ')}, LP removed ${lock.tokens.filter((t) => t.flow!.lp === 'removed').length}.`);
console.log(`SHA-256 ${hash}\nCommit and push validation/forward/ now.`);
process.exit(0);
