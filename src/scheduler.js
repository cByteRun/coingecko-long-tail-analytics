import { latestSnapshot, saveSnapshot, launchHistory } from './database.js';
import { observed } from './coingecko.js';
import { scanPools, selection, megafilter, cohortPools } from './dex/megafilter.js';
import { newPools } from './dex/new-pools.js';
import { dueLaunches } from './dex/survival.js';
import { categoryIndex } from './market/categories.js';

let pending;
async function collect(trigger) {
  const now = Date.now();
  const history = launchHistory(now - 32 * 86400000);
  const previous = latestSnapshot();
  const [pools, categories, launches] = await Promise.all([
    scanPools(), categoryIndex().catch(() => null), newPools().catch(() => null),
  ]);
  const primary = previous?.schemaVersion === 2 ? [...new Set([...pools, ...previous.pools].map((pool) => pool.address))] : [];
  const checks = dueLaunches(history, now);
  const [cohort, launchChecks] = await Promise.all([
    Promise.all(Array.from({ length: Math.ceil(primary.length / 20) }, (_, index) =>
      cohortPools(primary.slice(index * 20, (index + 1) * 20)).catch(() => []))).then((parts) => parts.flat()),
    Promise.all(Array.from({ length: Math.ceil(checks.length / 20) }, (_, index) =>
      cohortPools(checks.slice(index * 20, (index + 1) * 20)).catch(() => []))).then((parts) => parts.flat()),
  ]);
  return saveSnapshot({
    schemaVersion: 2, asOf: observed(), trigger, source: { provider: 'CoinGecko Onchain API', endpoint: megafilter },
    selection, pools,
    cohort: [...new Map([...cohort, ...pools].map((pool) => [pool.address, pool])).values()],
    launches: launches?.pools ?? [], launchChecks,
    launchStatus: launches ? 'available' : 'unavailable',
    sectorIndex: categories?.index ?? previous?.sectorIndex ?? {},
    sectorContext: categories ? { observedAt: categories.asOf, sectors: categories.context } : previous?.sectorContext ?? null,
    categoryStatus: categories ? 'available' : previous?.sectorIndex ? 'cached' : 'unavailable',
  });
}
export function refresh(trigger = 'manual') {
  pending ??= collect(trigger).finally(() => { pending = undefined; });
  return pending;
}

export function startScheduler() {
  const minutes = Number(process.env.SNAPSHOT_INTERVAL_MINUTES ?? 0);
  if (!process.env.COINGECKO_API || !Number.isFinite(minutes) || minutes < 5 || minutes > 1440) return () => {};
  const tick = async () => {
    try {
      const snapshot = await refresh('scheduled');
      console.log('Scheduled snapshot saved', snapshot.asOf, '| launch feed', snapshot.launchStatus,
        '| new pools', snapshot.launches.length, '| reserve measurements', snapshot.launchChecks.length);
    } catch (error) {
      console.warn('Scheduled snapshot failed:', error.status ?? error.name);
    }
  };
  const timer = setInterval(tick, minutes * 60000);
  timer.unref();
  console.log('Snapshot scheduler enabled | interval', minutes, 'minutes');
  void tick();
  return () => clearInterval(timer);
}
