import { aggregates } from '../intelligence/metrics.js';

export function infographic(market, sectorName) {
  const sector = market.sectors.find((item) => item.name === sectorName);
  const pools = market.pools.filter((pool) => !sector || pool.sector === sector.name);
  const volumeLeaders = [...pools].filter((pool) => Number.isFinite(pool.volumeUsd.h24))
    .sort((a, b) => b.volumeUsd.h24 - a.volumeUsd.h24).slice(0, 3)
    .map((pool) => ({ address: pool.address, name: pool.name, dexId: pool.dexId, volume: pool.volumeUsd.h24 }));
  const leaders = sector?.drivers.length ? sector.drivers.slice(0, 3) : volumeLeaders;
  return {
    title: sector?.name === 'Solana' ? 'SOL pool recap'
      : sector ? sector.name + ' · Solana DEX recap' : 'Solana DEX recap', summary: aggregates(pools),
    coverage: aggregates(market.pools), leaders, sector: sector ?? null,
  };
}
