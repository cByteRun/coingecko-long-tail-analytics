/**
 * Forward test, step 2: grade every lock whose horizon has come.
 *
 *   node --env-file-if-exists=.env scripts/forward-grade.ts
 *
 * Reads each locked pool again from CoinGecko (`pools/multi`, 30 pools a call), classifies it with the locked
 * observation as the previous one, and writes validation/forward/grades/<lock>-h<horizon>.json. A horizon is graded on
 * the first run at least `forward.horizons` hours after the snapshot and within `forward.graceHours` of it. A missed
 * window is reported and never graded later. The results print whatever they show.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { methodology as m } from '../shared/methodology.ts';
import { cg, solana } from '../server/coingecko.ts';
import { classify } from '../server/lifecycle/classify.ts';
import { forwardDir, readLocks, summarize, type Grade, type GradeToken } from '../server/forward.ts';
import { normalizeList } from '../server/universe/pools.ts';

const hour = 3600000;
const now = Date.now();
let failed = false;
const ledger = existsSync(`${forwardDir}ledger.csv`) ? readFileSync(`${forwardDir}ledger.csv`, 'utf8') : '';
mkdirSync(`${forwardDir}grades`, { recursive: true });

for (const lock of readLocks()) {
  // The lock must match the hash written when it was made.
  const hash = createHash('sha256').update(readFileSync(`${forwardDir}locks/${lock.id}.json`)).digest('hex');
  if (!ledger.includes(`,${hash}`)) throw new Error(`Lock ${lock.id} does not match its ledger hash.`);
  for (const horizon of m.forward.horizons) {
    const file = `${forwardDir}grades/${lock.id}-h${horizon}.json`;
    if (existsSync(file)) continue;
    const due = Date.parse(lock.snapshotAsOf) + horizon * hour;
    if (now < due) { console.log(`${lock.id} h${horizon}: due ${new Date(due).toISOString()}.`); continue; }
    if (now > due + m.forward.graceHours * hour) { console.log(`${lock.id} h${horizon}: window missed, not graded.`); continue; }

    const byPool = new Map<string, ReturnType<typeof normalizeList>[number]>();
    let batchFailed = false;
    const pools = [...new Set(lock.tokens.map((token) => token.pool))];
    for (let i = 0; i < pools.length; i += 30) {
      const batch = pools.slice(i, i + 30);
      try {
        for (const o of normalizeList(await cg(`${solana}/pools/multi/${batch.join(',')}`, { include: 'base_token,dex' }, 60000))) byPool.set(o.pool, o);
      } catch (error) {
        batchFailed = true;
        console.error(`pools/multi failed for ${batch.length} pools: ${(error as Error).name}`);
        break;
      }
    }
    if (batchFailed || byPool.size === 0) {
      console.error(`${lock.id} h${horizon}: CoinGecko read incomplete. Retry within the grade window.`);
      failed = true;
      continue;
    }
    const gradedAt = new Date();
    const tokens: GradeToken[] = lock.tokens.map((token) => {
      const o = byPool.get(token.pool);
      if (!o) return { mint: token.mint, reserveUsd: null, trades24h: null, volume24h: null, state: null, code: null };
      const result = classify(o.metrics, { state: token.state, reserveUsd: token.metrics.reserveUsd, metrics: token.metrics },
        token.poolCreatedAt, gradedAt.getTime(), `${token.mint}|${gradedAt.toISOString()}`);
      return { mint: token.mint, reserveUsd: o.metrics.reserveUsd, trades24h: o.metrics.trades.h24, volume24h: o.metrics.volume.h24, state: result.state, code: result.code };
    });
    const grade: Grade = {
      lock: lock.id, horizon, gradedAt: gradedAt.toISOString(),
      hours: Math.round((gradedAt.getTime() - Date.parse(lock.snapshotAsOf)) / hour * 10) / 10, methodology: m.version, tokens,
    };
    writeFileSync(file, JSON.stringify(grade) + '\n');
    const summary = summarize(lock, grade);
    console.log(`\n${lock.id} graded at ${grade.hours}h (horizon ${horizon}h), ${byPool.size} of ${pools.length} pools re-read.`);
    console.log('| Locked | Tokens | Re-read | Faded | Alive | Declining | Zombie | Reviving | Dormant | Unknown | $1K Exit narrowed |');
    console.log('| --- | ---: | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |');
    for (const row of summary.rows) {
      if (!row.locked) continue;
      console.log(`| ${row.state} | ${row.locked} | ${row.read} | ${row.faded} of ${row.read} | ${['Golden', 'Alive', 'Declining', 'Zombie', 'Reviving', 'Dormant', 'Unknown'].map((s) => row.to[s as keyof typeof row.to]).join(' | ')} | ${row.exitNarrowed} of ${row.exitRead} |`);
    }
    for (const test of summary.tests) {
      console.log(`${test.id} ${test.state} faded more often than ${test.against}: ${test.k} of ${test.n} against ${test.baseK} of ${test.baseN}, one-sided Fisher p ${test.p?.toFixed(4) ?? 'n/a'}, ${test.supported ? 'supported' : 'not supported'}.`);
    }
    for (const row of summary.flows ?? []) console.log(`Liquidity Flow ${row.level}: ${row.locked} locked, ${row.read} re-read, ${row.faded} of ${row.read} faded.`);
    for (const test of summary.flowTests ?? []) {
      console.log(`${test.id} ${test.level} faded more often than ${test.against}: ${test.k} of ${test.n} against ${test.baseK} of ${test.baseN}, one-sided Fisher p ${test.p?.toFixed(4) ?? 'n/a'}, ${test.supported ? 'supported' : 'not supported'}.`);
    }
    for (const test of summary.markerTests ?? []) {
      console.log(`${test.id} ${test.label} faded more often than ${test.against}: ${test.k} of ${test.n} against ${test.baseK} of ${test.baseN}, one-sided Fisher p ${test.p?.toFixed(4) ?? 'n/a'}, ${test.supported ? 'supported' : 'not supported'}.`);
    }
  }
}
process.exit(failed ? 1 : 0);
