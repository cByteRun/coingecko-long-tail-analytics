import type { LiquidityFlow, Metrics, State } from './types.ts';

export const venue = (id: string) => ({ 'pump-fun': 'Pump.fun', pumpswap: 'PumpSwap', raydium: 'Raydium', 'raydium-clmm': 'Raydium', 'raydium-cp': 'Raydium', 'raydium-launchlab': 'LaunchLab', meteora: 'Meteora', 'meteora-damm-v2': 'Meteora', 'meteora-dbc': 'Meteora DBC', orca: 'Orca' } as Record<string, string>)[id] ?? id;

export type DexMapRow = { mint: string; symbol: string; image: string | null; state: State; dex: string; metrics: Pick<Metrics, 'reserveUsd' | 'volume'>; liquidity?: LiquidityFlow | null };

function flowOf(list: DexMapRow[]) {
  const read = list.filter((row) => row.liquidity && row.liquidity.level !== 'Unknown' && row.liquidity.reserveBefore != null && row.liquidity.reserveNow != null);
  const before = read.reduce((sum, row) => sum + row.liquidity!.reserveBefore!, 0);
  const now = read.reduce((sum, row) => sum + row.liquidity!.reserveNow!, 0);
  return {
    read: read.length, net: now - before, change: before > 0 ? now / before - 1 : null,
    inflow: read.filter((row) => row.liquidity!.level === 'Inflow').length,
    outflow: read.filter((row) => row.liquidity!.level === 'Outflow').length,
    removed: read.filter((row) => row.liquidity!.lp === 'removed').length,
  };
}

export function dexMapReading(rows: DexMapRow[]) {
  const pooled = rows.filter((row) => (row.metrics.reserveUsd ?? 0) > 0);
  if (pooled.length < 2) return null;
  const groups = new Map<string, DexMapRow[]>();
  for (const row of pooled) {
    const name = venue(row.dex);
    const group = groups.get(name);
    if (group) group.push(row);
    else groups.set(name, [row]);
  }
  const reserveOf = (list: DexMapRow[]) => list.reduce((sum, row) => sum + row.metrics.reserveUsd!, 0);
  const ranked = [...groups.entries()].map(([name, list]) => ({ name, list, reserve: reserveOf(list) }))
    .sort((a, b) => b.reserve - a.reserve || a.name.localeCompare(b.name));
  const lanesShown = 7;
  const other = ranked.length > lanesShown ? ranked.slice(lanesShown - 1).flatMap((lane) => lane.list) : [];
  const lanes = other.length ? [...ranked.slice(0, lanesShown - 1), { name: 'Other', list: other, reserve: reserveOf(other) }] : ranked;
  const logs = pooled.map((row) => Math.log10(row.metrics.reserveUsd!));
  const min = Math.floor(Math.min(...logs) * 2) / 2;
  const max = Math.ceil(Math.max(...logs) * 2) / 2;
  return { pooled, lanes: lanes.map((lane) => ({ ...lane, flow: flowOf(lane.list) })), ranked, total: reserveOf(pooled), min, max };
}

export function mapJitter(text: string) {
  let value = 0;
  for (const char of text) value = (value * 31 + char.charCodeAt(0)) >>> 0;
  return (value % 1000) / 1000;
}
