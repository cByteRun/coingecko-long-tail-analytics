import { methodology as m } from '../shared/methodology.ts';
import type { GoldenEvidence, Metrics, State, StateCode, Trade } from '../shared/types.ts';
import { cg, solana, sourceMode } from './coingecko.ts';
import { goldenCandidate, holdEvidence, setupEvidence, tradeRow } from './lifecycle/flow.ts';
import { holdersSeries } from './lifecycle/holders.ts';
import type { PriorMetrics } from './lifecycle/classify.ts';

/**
 * Reads for the Golden rule at a snapshot, docs/METHODOLOGY.md#golden-setup-and-confirmation. Analyst key only.
 * A token that was a Golden setup or Golden gets a hold read: the trades since its previous read. A candidate that passes
 * the checks needing no trades gets a setup read: every trade of the last `golden.flowHours` and the holder series,
 * at most once every `golden.setupEveryMinutes`. At most `golden.candidates` tokens are read, hold reads first.
 */
export interface GoldenInput {
  mint: string;
  pool: string;
  score: number;
  metrics: Metrics;
  previous: { state: State; code: StateCode | null; metrics: PriorMetrics } | null;
}

const minute = 60000;

/** Every trade of the pool between two times (seconds), newest first, up to `golden.pages` pages. */
async function rangeTrades(pool: string, from: number, to: number): Promise<{ trades: Trade[]; complete: boolean }> {
  const trades: Trade[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < m.golden.pages; page++) {
    const response: any = await cg(`${solana}/pools/${pool}/trades/range`, { from, to, ...(cursor ? { cursor } : {}) }, 5 * minute);
    trades.push(...(response?.data ?? []).map(tradeRow));
    cursor = response?.meta?.next_cursor ?? null;
    if (!cursor) break;
  }
  return { trades: trades.filter((trade) => !!trade.wallet && trade.usd > 0), complete: !cursor };
}

/** Holds a setup or Golden from the previous observation. */
const holding = (input: GoldenInput) => !!input.previous?.metrics.golden
  && (input.previous.code === 'STATE_ALIVE_GOLDEN_SETUP' || input.previous.state === 'Golden');

export async function readGolden(inputs: GoldenInput[], at: Date): Promise<{ evidence: Map<string, GoldenEvidence>; reads: number; errors: string[] }> {
  const evidence = new Map<string, GoldenEvidence>();
  const errors: string[] = [];
  if (sourceMode() !== 'pro') return { evidence, reads: 0, errors };
  const now = at.getTime();
  const iso = at.toISOString();
  const to = Math.floor(now / 1000);
  const holds = inputs.filter(holding);
  const due = (input: GoldenInput) => {
    const last = input.previous?.metrics.golden;
    return !last || now - Date.parse(last.setupAt) >= m.golden.setupEveryMinutes * minute;
  };
  const setups = inputs.filter((input) => !holding(input) && goldenCandidate(input.score, input.metrics))
    .sort((a, b) => (b.metrics.volume.h24 ?? 0) - (a.metrics.volume.h24 ?? 0));
  const picked = [...holds, ...setups.filter(due)].slice(0, m.golden.candidates);
  // A candidate read within the cadence keeps its last setup figures for display; a setup is recorded only on a fresh read.
  for (const input of setups) {
    const last = input.previous?.metrics.golden;
    if (!picked.includes(input) && last?.read === 'setup') evidence.set(input.mint, last);
  }

  await Promise.all(picked.map(async (input) => {
    const previous = input.previous?.metrics.golden;
    try {
      if (holding(input) && previous) {
        const from = Math.floor(Date.parse(previous.to) / 1000);
        const read = await rangeTrades(input.pool, from, to).catch(() => ({ trades: [] as Trade[], complete: false }));
        const before = input.previous!.metrics.reserveUsd;
        const reserveChange = before && input.metrics.reserveUsd != null ? input.metrics.reserveUsd / before - 1 : null;
        evidence.set(input.mint, holdEvidence({
          previous, trades: read.trades, complete: read.complete, from: new Date(from * 1000).toISOString(), to: iso, reserveChange, at: iso,
        }));
        return;
      }
      const from = to - m.golden.flowHours * 3600;
      const [read, holders] = await Promise.all([
        rangeTrades(input.pool, from, to),
        cg(`${solana}/tokens/${input.mint}/holders_chart`, { days: m.holders.days }, m.holders.cacheMinutes * minute).then(holdersSeries).catch(() => null),
      ]);
      evidence.set(input.mint, setupEvidence({
        trades: read.trades, complete: read.complete, from: new Date(from * 1000).toISOString(), to: iso,
        reserveUsd: input.metrics.reserveUsd, holders: holders?.points ?? null, at: iso,
      }));
    } catch (error) {
      errors.push(`golden ${input.mint.slice(0, 6)}: ${(error as Error).message}`);
    }
  }));
  return { evidence, reads: picked.length, errors };
}
