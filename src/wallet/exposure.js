import { latestSnapshot } from '../database.js';
import { sectorOf } from '../market/sectors.js';
import { pct, sum } from '../intelligence/metrics.js';

export function exposure(positions) {
  const index = latestSnapshot()?.sectorIndex ?? {};
  const totals = new Map();
  const values = positions.map((position) => {
    const sector = sectorOf(position.mint, index);
    if (Number.isFinite(position.value)) totals.set(sector, (totals.get(sector) ?? 0) + position.value);
    return { ...position, sector };
  });
  const total = sum([...totals.values()]);
  return {
    positions: values.sort((a, b) => (b.value ?? -1) - (a.value ?? -1)), total,
    priced: values.filter((position) => Number.isFinite(position.value)).length,
    sectors: [...totals].map(([name, value]) => ({ name, value, share: pct(value, total) })),
  };
}
