/**
 * Freeze one real observation as a validation case: inputs, previous observation, trade sample, holder data,
 * evidence links and the output Token Pulse stored. `test/cases.test.ts` replays every case.
 *
 *   node --env-file-if-exists=.env scripts/freeze-case.ts <id> <mint> <group> "<question>" [snapshotId]
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import type { StateCode, Trade } from '../shared/types.ts';
import { cg, num, solana, sourceMode } from '../server/coingecko.ts';
import { latestTokenSnapshot, snapshotHistory, tokenHistory } from '../server/store.ts';
import { history, snapshot as readSnapshot, timeline, tokenInfo, tokens } from '../server/storage/store.ts';
import { walletConcentration } from '../server/detectors/zombie.ts';
import type { HolderInput } from '../server/exit.ts';
import { methodology } from '../shared/methodology.ts';
import { flowWindowOk } from '../server/lifecycle/liquidity.ts';
import { replay, type Replay } from './cases.ts';

const [id, mint, group, question, snapshotArg] = process.argv.slice(2);
if (!id || !mint || !group || !question) throw new Error('Usage: freeze-case.ts <id> <mint> <group> "<question>" [snapshotId]');

const found = snapshotArg ? (await snapshotHistory(Number(snapshotArg)))[0] : await latestTokenSnapshot(mint);
const row = found && (await readSnapshot(found.id))!.rows.find((item) => item.mint === mint);
const token = (await tokens()).get(mint);
if (!found || !row || !token) throw new Error('No snapshot with this mint.');
const at = found.asOf.getTime();
const readings = (await tokenHistory(mint)).filter((item) => item.asOf.getTime() < at);
const previous = readings.at(-1);
// The timeline has the readings a thinned history leaves out: the previous one must be the one the snapshot read.
const line = (await timeline()).readings(mint, at - 1);
if (line.length && line.at(-1)!.t !== previous?.asOf.getTime()) throw new Error('The previous observation is thinned from the store. Freeze a case within `history.hotHours` of its snapshot.');
// The reserve high the snapshot classified against: the highest earlier reading in `reserveWindowHours`, as server/snapshot.ts reads it.
const reserves = line.filter(({ t, reserve }) => t >= at - methodology.reserveWindowHours * 3600000 && reserve != null).map(({ reserve }) => reserve!);
const reserveHigh = reserves.length ? Math.max(...reserves) : null;
const asOf = found.asOf.toISOString();
const transition = (await history(mint)).moves.find((move) => move.at === asOf);

const trades: Trade[] = ((await cg(`${solana}/pools/${token.pool}/trades`, {}, 0))?.data ?? [])
  .map(({ attributes: a }: any) => ({ at: a.block_timestamp, kind: a.kind === 'sell' ? 'sell' : 'buy', usd: num(a.volume_in_usd) ?? 0, wallet: a.tx_from_address, tx: a.tx_hash }))
  .filter((trade: Trade) => trade.wallet && trade.usd > 0);

let info = (await tokenInfo(mint))?.info as any;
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

// Liquidity Flow: the same token's observation nearest `liquidityFlow.hours` earlier, kept only inside the tolerance.
const flowTarget = at - methodology.liquidityFlow.hours * 3600000;
const flowRow = [...readings].sort((a, b) => Math.abs(a.asOf.getTime() - flowTarget) - Math.abs(b.asOf.getTime() - flowTarget))[0];
const flowBefore = flowRow && flowWindowOk(found.asOf, flowRow.asOf) ? { asOf: flowRow.asOf.toISOString(), metrics: flowRow.metrics } : null;
const largest = [...trades].sort((a, b) => b.usd - a.usd).slice(0, 5);
const fetchedAt = new Date().toISOString();

const record = {
  id, group, question,
  token: { mint, symbol: token.symbol, name: token.name, pool: token.pool, dex: token.dex, launchpad: token.launchpad, sector: token.sector, poolCreatedAt: token.poolCreatedAt },
  snapshot: { id: found.id, asOf, source: found.source, trendingRank: row.trendingRank },
  previous: previous ? {
    asOf: previous.at, state: previous.state, reserveUsd: previous.metrics.reserveUsd, metrics: previous.metrics,
    code: previous.code as StateCode | null, reserveHigh,
  } : null,
  transition: transition ? { from: transition.from, to: transition.to, reason: transition.reason } : null,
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
