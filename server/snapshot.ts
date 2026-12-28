import { methodology as m } from '../shared/methodology.ts';
import { coingeckoImage } from '../shared/icons.ts';
import { access, cg, solana, sourceMode, trackCoinGeckoRequests } from './coingecko.ts';
import type { StoredInfo, StoredState, StoredToken } from './storage/format.ts';
import { packSignals } from './storage/signals.ts';
import { history, infoRead, timeline, tokens, writeStore, type Draft, type NewSnapshot } from './storage/store.ts';
import { dataChanged } from './store.ts';
import { classify, type PriorMetrics } from './lifecycle/classify.ts';
import { poolAge, scoreOf, zombieSignals } from './detectors/zombie.ts';
import { readGolden } from './golden-read.ts';
import { trackedMints } from './tracked.ts';
import { ensureDailyReport } from './media/daily.ts';
import { mainPool, launchpadOf, normalizeList, sectorOf, type PoolObservation } from './universe/pools.ts';
import type { Source, State, StateCode } from '../shared/types.ts';

const include = 'base_token,dex';
let running: ReturnType<typeof collect> | null = null;

async function pages(path: string, count: number, query: Record<string, string | number> = {}) {
  const found: PoolObservation[] = [];
  const errors: string[] = [];
  for (let page = 1; page <= count; page++) {
    try {
      const list = normalizeList(await cg(path, { include, page, ...query }, 5 * 60000));
      found.push(...list);
      if (list.length < 20) break;
    } catch (error) {
      errors.push(`${path} p${page}: ${(error as Error).message}`);
      break;
    }
  }
  return { found, errors };
}

/** Pro plan: sample launches of known age through Megafilter to seed survival cohorts. */
async function launchSamples() {
  if (sourceMode() !== 'pro') return { found: [] as PoolObservation[], errors: [] as string[] };
  const buckets = [[24, 48], [168, 192], [720, 744], [2160, 2184]];
  const found: PoolObservation[] = [];
  const errors: string[] = [];
  for (const [min, max] of buckets) {
    const result = await pages('/onchain/pools/megafilter', m.collection.samplePages / buckets.length, {
      networks: 'solana', pool_created_hour_min: min, pool_created_hour_max: max, sort: 'pool_created_at_desc',
    });
    found.push(...result.found);
    errors.push(...result.errors);
  }
  return { found, errors };
}

/** CoinGecko token info for tokens that have none yet, trending first, then the newest: sector, holders, links and a missing image. */
async function readInfo(known: Iterable<StoredToken>, trending: Set<string>, limit: number) {
  const read = await infoRead();
  const pending = [...known].filter((token) => !read[token.mint])
    .sort((a, b) => Number(trending.has(b.mint)) - Number(trending.has(a.mint)) || (a.firstSeenAt < b.firstSeenAt ? 1 : -1)).slice(0, limit);
  const found = new Map<string, { info: StoredInfo; sector?: string; image?: string }>();
  for (const { mint, launchpad } of pending) {
    const at = new Date().toISOString();
    try {
      const { data } = await cg(`${solana}/tokens/${mint}/info`, {}, 6 * 3600000);
      const a = data?.attributes ?? {};
      const categories: string[] = a.categories ?? [];
      found.set(mint, {
        sector: sectorOf(categories, launchpad),
        info: { at, info: {
          categories, description: a.description ?? null, holders: a.holders ?? null, gtScore: a.gt_score ?? null,
          websites: a.websites ?? [],
          coingeckoId: a.coingecko_coin_id ?? null,
        } },
        ...(a.image_url && a.image_url !== 'missing.png' ? { image: coingeckoImage(a.image_url) } : {}),
      });
    } catch {
      found.set(mint, { info: { at, info: null } });
    }
  }
  return found;
}
async function enrich(draft: Draft, found: Awaited<ReturnType<typeof readInfo>>) {
  const [known, info] = [await draft.tokens(), await draft.info()];
  for (const [mint, { info: read, sector, image }] of found) {
    const token = known.get(mint);
    if (!token) continue;
    info[mint] = read;
    known.set(mint, { ...token, sector: sector ?? token.sector, image: image ?? token.image });
  }
}

export function takeSnapshot() {
  running ??= trackCoinGeckoRequests(collect).finally(() => (running = null));
  return running;
}

async function collect(usage: { requests: number }) {
  const [known, line] = await Promise.all([tokens(), timeline()]);
  const plan = m.collection[access()];
  const now = new Date();
  const errors: string[] = [];
  const seen = new Map<string, { observation: PoolObservation; pools: PoolObservation[]; sources: Set<Source>; rank: number | null }>();
  const add = (list: PoolObservation[], source: Source, ranked = false) => list.forEach((observation, index) => {
    const entry = seen.get(observation.mint);
    if (!entry) {
      seen.set(observation.mint, { observation, pools: [observation], sources: new Set([source]), rank: ranked ? index + 1 : null });
      return;
    }
    entry.sources.add(source);
    if (ranked && entry.rank == null) entry.rank = index + 1;
    entry.pools.push(observation);
    entry.observation = mainPool(entry.pools) ?? entry.observation;
  });

  const trending = await pages(`${solana}/trending_pools`, m.collection.trendingPages, { duration: '24h' });
  const fresh = await pages(`${solana}/new_pools`, plan.newPages);
  const launches = await launchSamples();
  errors.push(...trending.errors, ...fresh.errors, ...launches.errors);
  // Trending ranks count unique tokens, so "of 100 trending pools" stays a count of distinct markets.
  add(trending.found, 'trending', true);
  add(fresh.found, 'new');
  add(launches.found, 'launch');

  // Refresh the rest of the observed cohort with pools/multi, `batch` pools per call. Tracked validation tokens come first.
  // Half of the remaining budget keeps young tokens current, the other half revisits the tokens read longest ago,
  // so every known token is observed again and states can be compared over days.
  const budget = plan.known;
  const chosen = new Map<string, StoredToken>();
  const take = (list: (StoredToken | undefined)[], limit: number) => {
    for (const token of list) {
      if (chosen.size >= limit) break;
      if (token && !seen.has(token.mint)) chosen.set(token.mint, token);
    }
  };
  take([...trackedMints()].map((mint) => known.get(mint)), budget);
  const young = chosen.size + Math.ceil((budget - chosen.size) / 2);
  const byMint = (a: StoredToken, b: StoredToken) => (a.mint < b.mint ? -1 : 1);
  take([...known.values()].sort((a, b) => (a.firstSeenAt === b.firstSeenAt ? byMint(a, b) : a.firstSeenAt < b.firstSeenAt ? 1 : -1)), young);
  // Never observed first, then the longest since the last observation.
  const lastRead = (token: StoredToken) => line.tokens.get(token.mint)?.at.at(-1) ?? -1;
  take([...known.values()].sort((a, b) => lastRead(a) - lastRead(b) || byMint(a, b)), budget);
  const stale = [...chosen.values()];
  for (let index = 0; index < stale.length; index += plan.batch) {
    const batch = stale.slice(index, index + plan.batch);
    try {
      add(normalizeList(await cg(`${solana}/pools/multi/${batch.map((row) => row.pool).join(',')}`, { include }, 5 * 60000)), 'cohort');
    } catch (error) {
      errors.push(`pools/multi: ${(error as Error).message}`);
    }
  }
  if (!seen.size) throw new Error(`Snapshot failed: ${errors.join('; ') || 'no pools returned'}`);

  const mints = [...seen.keys()];
  const previous = new Map<string, { state: State; code: StateCode | null; metrics: PriorMetrics; reserveHigh: number | null }>();
  const windowStart = now.getTime() - m.reserveWindowHours * 3600000;
  for (const mint of mints) {
    const last = (await history(mint)).readings.at(-1);
    if (!last) continue;
    const reserves = line.readings(mint).filter(({ t, reserve }) => t >= windowStart && reserve != null).map(({ reserve }) => reserve!);
    previous.set(mint, { state: last.state, code: last.code as StateCode | null, metrics: last.metrics, reserveHigh: reserves.length ? Math.max(...reserves) : null });
  }

  // Golden reads (Analyst key): hold reads for setups and Golden tokens, setup reads for candidates. Stored with the metrics.
  const golden = await readGolden([...seen].map(([mint, { observation: o }]) => ({
    mint, pool: o.pool, metrics: o.metrics, previous: previous.get(mint) ?? null,
    score: scoreOf(zombieSignals(o.metrics, undefined, poolAge(o.poolCreatedAt, now.getTime()))),
  })), now);
  errors.push(...golden.errors);
  for (const [mint, evidence] of golden.evidence) seen.get(mint)!.observation.metrics.golden = evidence;

  const tokenRows: StoredToken[] = [];
  const rows: StoredState[] = [];
  const moves: NewSnapshot['moves'] = [];
  for (const [mint, { observation: o, sources, rank }] of seen) {
    tokenRows.push({
      mint, pool: o.pool, symbol: o.symbol, name: o.name, image: o.image, dex: o.dex, launchpad: launchpadOf(mint, o.dex), sector: 'Unclassified',
      poolCreatedAt: o.poolCreatedAt ? new Date(o.poolCreatedAt).toISOString() : null, firstSeenAt: now.toISOString(), sources: [...sources],
    });
    const before = previous.get(mint);
    const result = classify(o.metrics, before ? { state: before.state, code: before.code, reserveUsd: before.metrics.reserveUsd, reserveHigh: before.reserveHigh, metrics: before.metrics } : null,
      o.poolCreatedAt, now.getTime(), `${mint}|${now.toISOString()}`);
    rows.push({
      mint, state: result.state, score: result.score, trendingRank: rank,
      // The main pool is stored with the metrics, so a later read can tell a pool change from a market change.
      signals: packSignals(result.signals), metrics: { ...o.metrics, pool: o.pool }, code: result.code, why: result.why,
    });
    if (before && before.state !== result.state) {
      moves.push({ mint, from: before.state, to: result.state, reason: result.why });
    }
  }
  const observed = new Map(known);
  for (const token of tokenRows) {
    const before = known.get(token.mint);
    // The first name, sector and image stay; the main pool and the lists the token was found in follow the observation.
    observed.set(token.mint, before ? { ...before, pool: token.pool, dex: token.dex, image: before.image ?? token.image, sources: [...new Set([...before.sources, ...token.sources])] } : token);
  }
  const info = await readInfo(observed.values(), new Set(trending.found.map((pool) => pool.mint)), plan.info);
  // The snapshot, its moves and its tokens are published by one manifest, so no reader sees a snapshot without its rows.
  const payload = { trending: trending.found.map((pool) => pool.mint), requests: usage.requests, errors, methodology: m.version, goldenReads: golden.reads };
  const id = await writeStore(async (draft) => {
    const stored = await draft.tokens();
    // An icon found while the snapshot was read is kept.
    for (const { mint } of tokenRows) stored.set(mint, { ...observed.get(mint)!, image: stored.get(mint)?.image ?? observed.get(mint)!.image });
    await enrich(draft, info);
    return draft.addSnapshot({ asOf: now, source: sourceMode(), payload, rows, moves });
  });
  dataChanged();
  await ensureDailyReport();
  return { id, asOf: now.toISOString(), tokens: seen.size, transitions: moves.length, requests: usage.requests, errors };
}
