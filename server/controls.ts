import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { ExitLevel, State, StateCode } from '../shared/types.ts';
import { probeExit } from './exit.ts';
import { classify } from './lifecycle/classify.ts';
import { mainPool, normalizeList } from './universe/pools.ts';

/**
 * Controls C1, docs/VALIDATION_OBSERVATIONS.md#controls: deep Solana markets whose expected reading was written before Token Pulse
 * classified them. Each is read from a recorded `tokens/{mint}/pools` response, so the check replays without a network.
 */
export const controlsDir = fileURLToPath(new URL('../validation/controls/', import.meta.url));

export interface Expected {
  rules: string; writtenAt: string; note: string;
  expect: { state: State[]; probeExit: ExitLevel[] };
  controls: { symbol: string; mint: string; story: string }[];
}

export interface ControlResult {
  symbol: string; mint: string; pool: string | null; reserveUsd: number | null;
  state: State; code: StateCode; score: number; probeExit: ExitLevel; pass: boolean; misses: string[];
}

export const readExpected = (): Expected => JSON.parse(readFileSync(`${controlsDir}expected.json`, 'utf8'));

/** One control from its recorded pools response: the main pool among pools where the mint is the base token, classified without history. */
export function scoreControl(control: Expected['controls'][number], response: unknown, expected: Expected['expect'], at: number): ControlResult {
  const pools = normalizeList(response).filter((pool) => pool.mint === control.mint);
  const main = mainPool(pools);
  const result = main
    ? classify(main.metrics, null, main.poolCreatedAt, at, `${control.mint}|control`)
    : { state: 'Unknown' as State, code: 'STATE_UNKNOWN_NO_DATA' as StateCode, score: 0 };
  const probe = probeExit(main?.metrics.reserveUsd ?? null).level;
  const misses = [
    ...(expected.state.includes(result.state) ? [] : [`state ${result.state} (${result.code})`]),
    ...(expected.probeExit.includes(probe) ? [] : [`$1K Exit ${probe}`]),
  ];
  return {
    symbol: control.symbol, mint: control.mint, pool: main?.pool ?? null, reserveUsd: main?.metrics.reserveUsd ?? null,
    state: result.state, code: result.code, score: result.score, probeExit: probe, pass: !misses.length, misses,
  };
}

/** The newest stored control result, or null. Missing files mean null, never an error. */
export function latestControls(): { recordedAt: string; methodology: string; rules: string; passed: number; total: number; results: ControlResult[] } | null {
  try {
    const dir = `${controlsDir}results`;
    if (!existsSync(dir)) return null;
    // Newest read first, then the newest methodology version of it.
    const name = readdirSync(dir).filter((file) => file.endsWith('.json')).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).at(-1);
    return name ? JSON.parse(readFileSync(`${dir}/${name}`, 'utf8')) : null;
  } catch {
    return null;
  }
}
