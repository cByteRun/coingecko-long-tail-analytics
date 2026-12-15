import type { PulseScope } from '../../shared/types.ts';
import { invalidateReads, readCache } from '../read-cache.ts';
import { dataVersion, previousLiquiditySnapshot } from '../store.ts';
import { autopsy, tokenDepth } from './autopsy.ts';
import { lifecycleFeed } from './feed.ts';
import { researchNow } from './now.ts';
import { pulse } from './pulse.ts';
import { screener } from './screener.ts';
import { liquidityMap, poolFlows } from './liquidity.ts';

/**
 * Shared results of the common screen reads, keyed by the data version (`dataVersion`): the newest snapshot and every
 * write that changes what the screens show. A request that finds a new version drops this instance's caches first, so
 * every instance serves new data on its next request. The TTL only bounds memory. Requests that carry a reader's visit
 * time or watchlist are computed for that request only.
 */
const viewTtl = 30 * 60_000;
const pulseViews = readCache<Awaited<ReturnType<typeof pulse>>>(12, viewTtl);
const screenerViews = readCache<Awaited<ReturnType<typeof screener>>>(8, viewTtl);
const liquidityViews = readCache<Awaited<ReturnType<typeof liquidityMap>>>(4, viewTtl);
const poolFlowViews = readCache<Awaited<ReturnType<typeof poolFlows>>>(4, viewTtl);
const feedViews = readCache<Awaited<ReturnType<typeof lifecycleFeed>>>(4, viewTtl);
const researchViews = readCache<Awaited<ReturnType<typeof researchNow>>>(2, viewTtl);
// Token Autopsy reads live trades and candles for the newest snapshot, so it keeps the short window it had.
const autopsyViews = readCache<Awaited<ReturnType<typeof autopsy>>>(20, 10_000);

let seen: string | undefined;
/** Read the data version and drop this instance's caches when another instance or process moved it. */
export async function syncReads() {
  const version = await dataVersion();
  if (seen !== undefined && seen !== version) invalidateReads();
  seen = version;
  return version;
}
// The API middleware checks the version once per request; a read outside a request (warm-up) checks it here.
const key = async (...parts: unknown[]) => JSON.stringify([seen ?? await syncReads(), ...parts]);

export async function cachedPulse(compareDays: number, scope: PulseScope, snapshotId?: number) {
  return pulseViews(await key(compareDays, scope, snapshotId), () => pulse(compareDays, scope, snapshotId));
}

export async function cachedScreener(snapshotId?: number, then?: Parameters<typeof screener>[2]) {
  return screenerViews(await key(snapshotId, then), () => screener(snapshotId, undefined, then));
}

/** Liquidity map of a snapshot, from its Token Screener rows. */
export async function cachedLiquidity(snapshotId?: number) {
  return liquidityViews(await key('liquidity', snapshotId), async () => liquidityMap(await cachedScreener(snapshotId)));
}

/** The live dashboard can show a dated map when the newest snapshot cannot be compared. */
export async function cachedLiveLiquidity() {
  return liquidityViews(await key('liquidity-live'), async () => {
    const current = await cachedLiquidity();
    if (current.read || !current.meta.asOf) return current;
    const earlier = await previousLiquiditySnapshot(new Date(current.meta.asOf));
    if (earlier === undefined) return current;
    const previous = await cachedLiquidity(earlier);
    return previous.read ? previous : current;
  });
}

/** Liquidity between pools of a snapshot, for Survival Study. */
export async function cachedPoolFlows(snapshotId?: number) {
  return poolFlowViews(await key('pools', snapshotId), async () => poolFlows(await cachedScreener(snapshotId)));
}

export async function cachedFeed(scope: 'trending' | 'all') {
  return feedViews(await key(scope), () => lifecycleFeed(scope));
}

export async function cachedResearchNow() {
  return researchViews(await key(), researchNow);
}

const depthViews = readCache<Awaited<ReturnType<typeof tokenDepth>>>(64, viewTtl);
export function cachedDepth(mint: string, snapshotId: number | undefined) {
  return depthViews(JSON.stringify([mint, snapshotId]), () => tokenDepth(mint, snapshotId));
}

export function cachedAutopsy(mint: string, snapshotId: number | undefined, move: string | undefined) {
  return autopsyViews(JSON.stringify([mint, snapshotId, move]), () => autopsy(mint, snapshotId, move));
}

/**
 * Compute the default screens after a snapshot, so the first reader after collection does not wait for them.
 * Sequential on purpose: the embedded database runs one query at a time and visitors' requests share it.
 */
export async function warmReads() {
  const started = performance.now();
  try {
    await syncReads();
    await cachedPulse(7, 'trending');
    await cachedScreener();
    await cachedFeed('trending');
    await cachedResearchNow();
    console.log(`Warmed default screens in ${Math.round(performance.now() - started)} ms`);
  } catch (error) {
    console.error('Warming the default screens failed:', (error as Error).message);
  }
}
