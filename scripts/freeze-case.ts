/**
 * Freeze one real observation as a validation case: inputs, previous observation, trade sample, holder data,
 * evidence links and the output Token Pulse stored. `test/cases.test.ts` replays every case.
 *
 *   PGLITE_DIR=<copy of data/pglite> node --env-file-if-exists=.env scripts/freeze-case.ts <id> <mint> <group> "<question>" [snapshotId]
 *
 * Point PGLITE_DIR at a copy of the database while the dev server runs.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { sql } from 'drizzle-orm';
import type { Metrics, Signal, State, StateCode, Trade } from '../shared/types.ts';
import { cg, num, solana, sourceMode } from '../server/coingecko.ts';
import { db } from '../server/db/client.ts';
import { walletConcentration } from '../server/detectors/zombie.ts';
import type { HolderInput } from '../server/exit.ts';
import { methodology } from '../shared/methodology.ts';
import { flowWindowOk } from '../server/lifecycle/liquidity.ts';
import { replay, type Replay } from './cases.ts';

const [id, mint, group, question, snapshotArg] = process.argv.slice(2);
if (!id || !mint || !group || !question) throw new Error('Usage: freeze-case.ts <id> <mint> <group> "<question>" [snapshotId]');

const database = await db();
const one = async <T extends Record<string, unknown>>(query: ReturnType<typeof sql>) => (await database.execute<T>(query)).rows[0];

const snapshot = await one<{ id: number; as_of: string; source: string }>(snapshotArg
  ? sql`select id, as_of, source from snapshots where id = ${Number(snapshotArg)}`
  : sql`select s.id, s.as_of, s.source from snapshots s join token_states t on t.snapshot_id = s.id and t.mint = ${mint} order by s.as_of desc limit 1`);
if (!snapshot) throw new Error('No snapshot with this mint.');
const row = await one<{ state: State; code: string | null; score: number; why: string; metrics: Metrics; signals: Signal[]; trending_rank: number | null }>(
  sql`select state, code, score, why, metrics, signals, trending_rank from token_states where snapshot_id = ${snapshot.id} and mint = ${mint}`);
const token = await one<{ symbol: string; name: string; pool: string; dex: string; launchpad: string; sector: string; pool_created_at: string | null; info: any }>(
  sql`select symbol, name, pool, dex, launchpad, sector, pool_created_at, info from tokens where mint = ${mint}`);
const previous = await one<{ as_of: string; state: State; code: StateCode | null; metrics: Metrics }>(
  sql`select as_of, state, code, metrics from token_states where mint = ${mint} and as_of < ${snapshot.as_of} order by as_of desc limit 1`);
// The reserve high the snapshot classified against: the highest earlier reading in `reserveWindowHours`, as server/snapshot.ts reads it.
const high = await one<{ reserve_high: number | null }>(
  sql`select max((metrics->>'reserveUsd')::float8) as reserve_high from token_states where mint = ${mint} and as_of < ${snapshot.as_of}
      and as_of >= ${new Date(Date.parse(snapshot.as_of) - methodology.reserveWindowHours * 3600000)}`);
const transition = await one<{ from_state: State; to_state: State; reason: string }>(
  sql`select from_state, to_state, reason from transitions where mint = ${mint} and as_of = ${snapshot.as_of}`);

const trades: Trade[] = ((await cg(`${solana}/pools/${token.pool}/trades`, {}, 0))?.data ?? [])
  .map(({ attributes: a }: any) => ({ at: a.block_timestamp, kind: a.kind === 'sell' ? 'sell' : 'buy', usd: num(a.volume_in_usd) ?? 0, wallet: a.tx_from_address, tx: a.tx_hash }))
  .filter((trade: Trade) => trade.wallet && trade.usd > 0);

let info = token.info;
if (!info?.holders) {
  const a = (await cg(`${solana}/tokens/${mint}/info`, {}, 0))?.data?.attributes ?? {};
  info = { ...info, holders: a.holders };
}
const holders: HolderInput = {
  top: null, top10Percent: num(info?.holders?.distribution_percentage?.top_10),
  marketCapUsd: row.metrics.marketCapUsd, fdvUsd: row.metrics.fdvUsd,
};
if (sourceMode() === 'pro') {
  try {
    holders.top = ((await cg(`${solana}/tokens/${mint}/top_holders`, { holders: 10 }, 0))?.data?.attributes?.holders ?? [])
      .map((holder: any) => ({ value: num(holder.value), percentage: num(holder.percentage), label: holder.label ?? null }));
  } catch (error) {
    console.warn('top_holders unavailable:', (error as Error).message);
  }
}

const asOf = new Date(snapshot.as_of).toISOString();
// Liquidity Flow: the same token's observation nearest `liquidityFlow.hours` earlier, kept only inside the tolerance.
const flowTarget = new Date(Date.parse(asOf) - methodology.liquidityFlow.hours * 3600000);
const flowRow = await one<{ as_of: string; metrics: Metrics }>(
  sql`select as_of, metrics from token_states where mint = ${mint} and as_of < ${snapshot.as_of}
      order by abs(extract(epoch from (as_of - ${flowTarget}::timestamptz))) limit 1`);
const flowBefore = flowRow && flowWindowOk(new Date(asOf), new Date(flowRow.as_of))
  ? { asOf: new Date(flowRow.as_of).toISOString(), metrics: flowRow.metrics } : null;
const largest = [...trades].sort((a, b) => b.usd - a.usd).slice(0, 5);
const fetchedAt = new Date().toISOString();

const record = {
  id, group, question,
  token: { mint, symbol: token.symbol, name: token.name, pool: token.pool, dex: token.dex, launchpad: token.launchpad, sector: token.sector, poolCreatedAt: token.pool_created_at ? new Date(token.pool_created_at).toISOString() : null },
  snapshot: { id: snapshot.id, asOf, source: snapshot.source, trendingRank: row.trending_rank },
  previous: previous ? {
    asOf: new Date(previous.as_of).toISOString(), state: previous.state, reserveUsd: previous.metrics.reserveUsd, metrics: previous.metrics,
    code: previous.code as StateCode | null, reserveHigh: high?.reserve_high == null ? null : Number(high.reserve_high),
  } : null,
  transition: transition ? { from: transition.from_state, to: transition.to_state, reason: transition.reason } : null,
  metrics: row.metrics,
  holders,
  tradeSample: { fetchedAt, minutesAfterSnapshot: Math.round((Date.parse(fetchedAt) - Date.parse(asOf)) / 60000), trades },
  evidence: {
    pool: `https://www.geckoterminal.com/solana/pools/${token.pool}`,
    token: `https://solscan.io/token/${mint}`,
    largestTrades: largest.map((trade) => ({ usd: Math.round(trade.usd), kind: trade.kind, wallet: trade.wallet, tx: `https://solscan.io/tx/${trade.tx}` })),
    top5WalletShare: walletConcentration(trades).top5Share,
  },
  stored: { methodology: methodology.version, state: row.state, code: row.code as StateCode | null, score: row.score, why: row.why },
  flowBefore,
  expected: null as unknown as Replay,
};

record.expected = replay(record);
mkdirSync('validation/cases', { recursive: true });
const file = `validation/cases/${id}-${token.symbol.replace(/[^\w-]/g, '').toLowerCase() || mint.slice(0, 6)}.json`;
writeFileSync(file, JSON.stringify(record, null, 2) + '\n');
console.log(`${file}: stored ${row.state} (${row.code}), now ${record.expected.state}, autopsy score ${record.expected.autopsyScore}, exit ${record.expected.exit.level}, flow ${record.expected.liquidity?.level ?? 'n/a'}${record.expected.liquidity?.lp ? ` LP ${record.expected.liquidity.lp}` : ''}, ${trades.length} trades ${record.tradeSample.minutesAfterSnapshot} min after snapshot`);
process.exit(0);
