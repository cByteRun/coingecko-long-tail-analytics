// Production side of the offline comparison. The reference implementation is in source-audit.py.
import { readFileSync } from 'node:fs';
import { mainPool, normalizeList } from '../server/universe/pools.ts';
import { methodology } from '../shared/methodology.ts';
import { poolDepth } from '../server/lifecycle/depth.ts';
import { tradeRow } from '../server/lifecycle/flow.ts';
import { topTraders } from '../server/lifecycle/traders.ts';
import { classify } from '../server/lifecycle/classify.ts';
import { probeExit } from '../server/exit.ts';
import { walletSides } from '../shared/participants.ts';
import { flowWindowOk, liquidityFlow } from '../server/lifecycle/liquidity.ts';
import { summarize, type Grade, type Lock } from '../server/forward.ts';
import type { Metrics } from '../shared/types.ts';

const input: {
  responses: { mint: string; body: unknown; asOf: string }[];
  tradeSamples: { data: unknown[] }[];
  grades: { lock: Lock; grade: Grade }[];
  flows: {
    token: { mint: string; pool: string; dex: string }; snapshot: { asOf: string };
    metrics: Metrics; flowBefore: { asOf: string; metrics: Metrics };
  }[];
} = JSON.parse(readFileSync(0, 'utf8'));
const pools = input.responses.map(({ mint, body, asOf }) => {
  const candidates = normalizeList(body).filter((row) => row.mint === mint);
  const pool = mainPool(candidates);
  if (!pool) return null;
  const { code, state, score, signals } = classify(pool.metrics, null, pool.poolCreatedAt, Date.parse(asOf));
  const shortlist = candidates.filter((row) => row.pool === pool.pool || (row.metrics.trades.h24 ?? 0) > 0)
    .sort((a, b) => Number(b.pool === pool.pool) - Number(a.pool === pool.pool)
      || (b.metrics.reserveUsd ?? 0) - (a.metrics.reserveUsd ?? 0)).slice(0, methodology.pools.compare);
  const { mainReserve, allReserve, ladder } = poolDepth({
    token: { ...pool, launchpad: '' },
    pools: shortlist.map((row) => ({ ...row, main: row.pool === pool.pool, reserveUsd: row.metrics.reserveUsd })),
    holderUsd: null, seed: '',
  });
  return {
    depth: { mainReserve, allReserve, ladder },
    pool: pool.pool, reserve: pool.metrics.reserveUsd, exit: probeExit(pool.metrics.reserveUsd),
    sides: walletSides(pool.metrics)?.counts ?? null,
    classification: { code, state, score, signals: signals.map(({ key, value, hit }) => ({ key, value, hit })) },
  };
});
const grades = input.grades.map(({ lock, grade }) => {
  const result = summarize(lock, grade);
  return {
    rows: result.rows.map(({ state, locked, read, faded }) => ({ state, locked, read, faded })),
    tests: result.tests.map(({ id, p, supported }) => ({ id, p, supported })),
  };
});
const flows = input.flows.map(({ token, snapshot, metrics, flowBefore }) => {
  const asOf = new Date(snapshot.asOf);
  const before = new Date(flowBefore.asOf);
  const result = liquidityFlow({ ...token, metrics }, { ...token, metrics: flowBefore.metrics, asOf: before }, asOf, token.mint);
  return { ...result, window: flowWindowOk(asOf, before) };
});
const tradeSamples = input.tradeSamples.map(({ data }) => {
  const trades = data.map(tradeRow).filter((trade) => !!trade.wallet && trade.usd > 0);
  const { window, rows } = topTraders({ trades, holders: null, read: { source: 'sample', complete: false }, seed: '' });
  return { window, rows: rows.map(({ wallet, boughtUsd, soldUsd, share, side }) => ({ wallet, boughtUsd, soldUsd, share, side })) };
});
console.log(JSON.stringify({ pools, grades, flows, tradeSamples }));
