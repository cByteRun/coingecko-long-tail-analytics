import { plainDeep } from '../shared/marks.ts';
import { readdirSync, readFileSync } from 'node:fs';
import { methodology } from '../shared/methodology.ts';
import type { Autopsy, Metrics, State, StateCode, Trade } from '../shared/types.ts';
import { poolAge, scoreOf, zombieSignals } from '../server/detectors/zombie.ts';
import { exitEstimate, type HolderInput } from '../server/exit.ts';
import { classify } from '../server/lifecycle/classify.ts';

/** A frozen real observation, written by scripts/freeze-case.ts. */
export interface Case {
  id: string;
  group: string;
  question: string;
  token: { mint: string; symbol: string; name: string; pool: string; dex: string; launchpad: string; sector: string; poolCreatedAt: string | null };
  snapshot: { id: number; asOf: string; source: string; trendingRank: number | null };
  previous: { asOf: string; state: State; reserveUsd: number | null; metrics?: Metrics | null } | null;
  transition: { from: State; to: State; reason: string } | null;
  metrics: Metrics;
  holders: HolderInput;
  tradeSample: { fetchedAt: string; minutesAfterSnapshot: number; trades: Trade[] };
  evidence: { pool: string; token: string; largestTrades: { usd: number; kind: string; wallet: string; tx: string }[]; top5WalletShare: number | null };
  /** What Token Pulse wrote to the database at the snapshot, under the methodology version of that time. */
  stored: { methodology: string; state: State; code: StateCode | null; score: number; why: string };
  /** What the current methodology computes from the same inputs. */
  expected: Replay;
}

export interface Replay {
  methodology: string;
  state: State;
  code: StateCode;
  score: number;
  why: string;
  autopsyScore: number;
  autopsySignals: string[];
  exit: Pick<Autopsy['exit'], 'level' | 'holderBasis' | 'shareOfReserve' | 'headline' | 'text'>;
}

export const caseDir = 'validation/cases';

export const readCases = (): Case[] => readdirSync(caseDir).filter((file) => file.endsWith('.json')).sort()
  .map((file) => JSON.parse(readFileSync(`${caseDir}/${file}`, 'utf8')) as Case);

/** Recompute everything a case pins, with no network and no database. */
export function replay(c: Case) {
  const seed = `${c.token.mint}|${c.snapshot.asOf}`;
  const state = classify(c.metrics, c.previous ? { state: c.previous.state, reserveUsd: c.previous.reserveUsd, metrics: c.previous.metrics ?? null } : null,
    c.token.poolCreatedAt, Date.parse(c.snapshot.asOf), seed);
  const signals = zombieSignals(c.metrics, c.tradeSample.trades, poolAge(c.token.poolCreatedAt, Date.parse(c.snapshot.asOf)));
  const exit = exitEstimate(c.holders, c.metrics.reserveUsd, seed);
  const expected: Replay = {
    methodology: methodology.version, state: state.state, code: state.code, score: state.score, why: state.why,
    autopsyScore: scoreOf(signals),
    autopsySignals: signals.filter((signal) => signal.hit).map((signal) => signal.key),
    exit: { level: exit.level, holderBasis: exit.holderBasis, shareOfReserve: exit.shareOfReserve, headline: exit.headline, text: exit.text },
  };
  // Marks only highlight snapshot values on screen; frozen cases compare the plain text.
  return plainDeep(expected);
}
