import { snapshots, latestSnapshot, snapshotAt } from '../database.js';
import { classify } from './sectors.js';
import { pct, sum } from '../intelligence/metrics.js';
import { readTokenMarkets } from './tokens.js';

const day = 86400000;
const tolerance = 30 * 60000;

export function rotation(current, previous) {
  const index = current.sectorIndex ?? {};
  const pools = current.pools.map((pool) => classify(pool, index));
  const prior = new Map((previous?.cohort ?? previous?.pools ?? []).map((pool) => [pool.address, pool.volumeUsd.h24]));
  const comparable = pools.filter((pool) => Number.isFinite(pool.volumeUsd.h24) && Number.isFinite(prior.get(pool.address)));
  const currentTotal = sum(comparable.map((pool) => pool.volumeUsd.h24));
  const priorTotal = sum(comparable.map((pool) => prior.get(pool.address)));
  const total = sum(pools.map((pool) => pool.volumeUsd.h24));
  const sectors = new Map();
  for (const pool of pools) {
    if (!sectors.has(pool.sector)) sectors.set(pool.sector, []);
    sectors.get(pool.sector).push(pool);
  }
  const rows = [...sectors].map(([name, sectorPools]) => {
    const volume = sum(sectorPools.map((pool) => pool.volumeUsd.h24));
    const matched = comparable.filter((pool) => pool.sector === name);
    const currentShare = pct(sum(matched.map((pool) => pool.volumeUsd.h24)), currentTotal);
    const previousShare = pct(sum(matched.map((pool) => prior.get(pool.address))), priorTotal);
    const change = priorTotal > 0 && currentTotal > 0 && matched.length ? matched.map((pool) => ({
      address: pool.address, name: pool.name, dexId: pool.dexId,
      volume: pool.volumeUsd.h24, previousVolume: prior.get(pool.address),
      delta: pct(pool.volumeUsd.h24, currentTotal) - pct(prior.get(pool.address), priorTotal),
    })).sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta)) : [];
    return { name, volume, poolCount: sectorPools.length, share: pct(volume, total),
      reserve: sum(sectorPools.map((pool) => pool.reserveUsd)), currentShare, previousShare,
      matchedCount: matched.length, delta: sum(change.map((pool) => pool.delta)), drivers: change };
  }).sort((a, b) => (b.volume ?? -1) - (a.volume ?? -1));
  return { pools, sectors: rows, comparison: {
    previousAsOf: previous?.asOf ?? null, matched: comparable.length,
    excluded: pools.length - comparable.length, currentTotal, priorTotal,
    inputs: comparable.map((pool) => ({
      address: pool.address, sector: pool.sector, currentVolume: pool.volumeUsd.h24, priorVolume: prior.get(pool.address),
    })),
  } };
}

export function market(asOf) {
  const current = asOf ? snapshotAt(asOf) : latestSnapshot();
  if (!current) return null;
  const target = Date.parse(current.asOf) - day;
  const previous = current.schemaVersion === 2 ? snapshots(target - tolerance)
    .filter((item) => item.schemaVersion === 2 && Math.abs(Date.parse(item.asOf) - target) <= tolerance)
    .sort((a, b) => Math.abs(Date.parse(a.asOf) - target) - Math.abs(Date.parse(b.asOf) - target))[0] : null;
  return { asOf: current.asOf, source: current.source, selection: current.selection,
    sectorContext: current.sectorContext ?? null, tokenMarkets: readTokenMarkets(current.tokenMarkets),
    legacy: current.schemaVersion === 1, categoryStatus: current.categoryStatus ?? 'unavailable',
    launchStatus: current.launchStatus ?? 'unavailable', ...rotation(current, previous) };
}
