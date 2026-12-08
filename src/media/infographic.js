import { aggregates } from '../intelligence/metrics.js';

export function infographic(market, sectorName) {
  const sector = market.sectors.find((item) => item.name === sectorName);
  const pools = market.pools.filter((pool) => !sector || pool.sector === sector.name);
  const leaders = [...pools].filter((pool) => Number.isFinite(pool.volumeUsd.h24))
    .sort((a, b) => b.volumeUsd.h24 - a.volumeUsd.h24).slice(0, 3)
    .map((pool) => ({ address: pool.address, name: pool.name, volume: pool.volumeUsd.h24 }));
  return {
    title: sector ? sector.name + ' on Solana' : 'Solana DEX recap', summary: aggregates(pools),
    coverage: aggregates(market.pools), leaders, sector: sector ?? null,
  };
}
