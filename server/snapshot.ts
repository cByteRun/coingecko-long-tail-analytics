import { methodology as m } from '../shared/methodology.ts';
import { coingeckoImage } from '../shared/icons.ts';
import { eq, inArray, sql } from 'drizzle-orm';
import { cg, solana, sourceMode, trackCoinGeckoRequests } from './coingecko.ts';
import { db } from './db/client.ts';
import { packSignals } from './db/signal-storage.ts';
import { dataChanged } from './store.ts';
import { snapshots, tokens, tokenStates, transitions } from './db/schema.ts';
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
    const result = await pages('/onchain/pools/megafilter', 2, {
      networks: 'solana', pool_created_hour_min: min, pool_created_hour_max: max, sort: 'pool_created_at_desc',
      include: 'base_token,quote_token,dex',
    });
    found.push(...result.found);
    errors.push(...result.errors);
  }
  return { found, errors };
}

async function enrichInfo(limit: number) {
  const database = await db();
  const pendingRows = await database.select({ mint: tokens.mint, launchpad: tokens.launchpad }).from(tokens)
    .where(sql`${tokens.infoAt} is null`).orderBy(sql`${tokens.firstSeenAt} desc`).limit(limit);
  for (const row of pendingRows) {
    try {
      const { data } = await cg(`${solana}/tokens/${row.mint}/info`, {}, 6 * 3600000);
      const a = data?.attributes ?? {};
      const categories: string[] = a.categories ?? [];
      await database.update(tokens).set({
        sector: sectorOf(categories, row.launchpad),
        infoAt: new Date(),
        info: {
          categories, description: a.description ?? null, holders: a.holders ?? null, gtScore: a.gt_score ?? null,
          websites: a.websites ?? [], twitter: a.twitter_handle ?? null, launchpadDetails: a.launchpad_details ?? null,
          coingeckoId: a.coingecko_coin_id ?? null,
        },
        ...(a.image_url && a.image_url !== 'missing.png' ? { image: coingeckoImage(a.image_url) } : {}),
      }).where(sql`${tokens.mint} = ${row.mint}`);
    } catch {
      await database.update(tokens).set({ infoAt: new Date() }).where(sql`${tokens.mint} = ${row.mint}`);
    }
  }
}

/** Keep `history.days` of token states and, on a hosted Postgres, at most `history.hostedRows`: whole snapshots, oldest first. */
async function pruneHistory() {
  const database = await db();
  await database.delete(tokenStates).where(sql`${tokenStates.asOf} < now() - make_interval(days => ${m.history.days})`);
  // The embedded database has no autovacuum: refresh the planner's statistics so time ranges use the as_of index.
  if (!process.env.DATABASE_URL?.trim()) {
    await database.execute(sql`analyze token_states`);
    return;
  }
  await database.execute(sql`
    delete from token_states where snapshot_id < (
      select coalesce(min(snapshot_id), 0) from (
        select snapshot_id, sum(count(*)) over (order by snapshot_id desc) as kept from token_states group by snapshot_id
      ) newest where kept <= ${m.history.hostedRows})`);
}

export function takeSnapshot() {
  running ??= trackCoinGeckoRequests(collect).finally(() => (running = null));
  return running;
}

async function collect(usage: { requests: number }) {
  const database = await db();
  const pro = sourceMode() === 'pro';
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

  const trending = await pages(`${solana}/trending_pools`, 5, { duration: '24h' });
  const fresh = await pages(`${solana}/new_pools`, pro ? 10 : 5);
  const launches = await launchSamples();
  errors.push(...trending.errors, ...fresh.errors, ...launches.errors);
  // Trending ranks count unique tokens, so "of 100 trending pools" stays a count of distinct markets.
  add(trending.found, 'trending', true);
  add(fresh.found, 'new');
  add(launches.found, 'launch');

  // Refresh the rest of the observed cohort with pools/multi, 30 pools per call. Tracked validation tokens come first.
  // Half of the remaining budget keeps young tokens current, the other half revisits the tokens read longest ago,
  // so every known token is observed again and states can be compared over days.
  const budget = pro ? 900 : 120;
  // The ordering runs in the database, so only the chosen pools leave it instead of every known token.
  const list = (mints: string[]) => sql.join(mints.map((mint) => sql`${mint}`), sql`, `);
  const unseen = seen.size ? sql`t.mint not in (${list([...seen.keys()])})` : sql`true`;
  const tracked = [...trackedMints()].filter((mint) => !seen.has(mint));
  const chosen = new Map<string, { mint: string; pool: string }>();
  const take = (rows: { mint: string; pool: string }[], limit: number) => {
    for (const row of rows) {
      if (chosen.size >= limit) break;
      chosen.set(row.mint, row);
    }
  };
  if (tracked.length) take((await database.execute<{ mint: string; pool: string }>(sql`select t.mint, t.pool from tokens t where t.mint in (${list(tracked)})`)).rows, budget);
  const young = chosen.size + Math.ceil((budget - chosen.size) / 2);
  take((await database.execute<{ mint: string; pool: string }>(sql`
    select t.mint, t.pool from tokens t where ${unseen} order by t.first_seen_at desc, t.mint limit ${young}`)).rows, young);
  // Never observed first, then the longest since the last observation.
  take((await database.execute<{ mint: string; pool: string }>(sql`
    select t.mint, t.pool from tokens t
    left join lateral (select s.as_of from token_states s where s.mint = t.mint order by s.as_of desc limit 1) last on true
    where ${unseen} order by last.as_of asc nulls first, t.mint limit ${budget}`)).rows, budget);
  const stale = [...chosen.values()];
  for (let index = 0; index < stale.length; index += 30) {
    const batch = stale.slice(index, index + 30);
    try {
      add(normalizeList(await cg(`${solana}/pools/multi/${batch.map((row) => row.pool).join(',')}`, { include }, 5 * 60000)), 'cohort');
    } catch (error) {
      errors.push(`pools/multi: ${(error as Error).message}`);
    }
  }
  if (!seen.size) throw new Error(`Snapshot failed: ${errors.join('; ') || 'no pools returned'}`);

  const mints = [...seen.keys()];
  const existing = new Map((await database.select({ mint: tokens.mint, sources: tokens.sources })
    .from(tokens).where(inArray(tokens.mint, mints))).map((row) => [row.mint, row.sources]));
  const previous = new Map<string, { state: State; code: StateCode | null; metrics: PriorMetrics; reserveHigh: number | null }>();
  const windowStart = new Date(now.getTime() - m.reserveWindowHours * 3600000);
  for (let index = 0; index < mints.length; index += 500) {
    const chunk = mints.slice(index, index + 500);
    const list = sql.join(chunk.map((mint) => sql`${mint}`), sql`, `);
    const result = await database.execute<{ mint: string; state: State; code: StateCode | null; metrics: PriorMetrics; reserve_high: number | null }>(sql`
      select last.mint, last.state, last.code, high.reserve_high, jsonb_build_object(
        'reserveUsd', last.metrics->'reserveUsd', 'golden', last.metrics->'golden',
        'volume', jsonb_build_object('h6', last.metrics->'volume'->'h6', 'h24', last.metrics->'volume'->'h24'),
        'wallets', jsonb_build_object('h6', last.metrics->'wallets'->'h6', 'h24', last.metrics->'wallets'->'h24')
      ) as metrics from
        (select distinct on (mint) mint, state, code, metrics from token_states where mint in (${list}) order by mint, as_of desc) last
      left join (select mint, max((metrics->>'reserveUsd')::float8) as reserve_high from token_states
        where mint in (${list}) and as_of >= ${windowStart} group by mint) high on high.mint = last.mint`);
    for (const row of result.rows) previous.set(row.mint, { state: row.state, code: row.code, metrics: row.metrics, reserveHigh: row.reserve_high == null ? null : Number(row.reserve_high) });
  }

  // Golden reads (Analyst key): hold reads for setups and Golden tokens, setup reads for candidates. Stored with the metrics.
  const golden = await readGolden([...seen].map(([mint, { observation: o }]) => ({
    mint, pool: o.pool, metrics: o.metrics, previous: previous.get(mint) ?? null,
    score: scoreOf(zombieSignals(o.metrics, undefined, poolAge(o.poolCreatedAt, now.getTime()))),
  })), now);
  errors.push(...golden.errors);
  for (const [mint, evidence] of golden.evidence) seen.get(mint)!.observation.metrics.golden = evidence;

  const tokenRows: (typeof tokens.$inferInsert)[] = [];
  const stateRows: Omit<typeof tokenStates.$inferInsert, 'snapshotId'>[] = [];
  const transitionRows: (typeof transitions.$inferInsert)[] = [];
  for (const [mint, { observation: o, sources, rank }] of seen) {
    const oldSources = existing.get(mint) ?? [];
    tokenRows.push({
      mint, pool: o.pool, symbol: o.symbol, name: o.name, image: o.image, dex: o.dex, launchpad: launchpadOf(mint, o.dex),
      poolCreatedAt: o.poolCreatedAt ? new Date(o.poolCreatedAt) : null, firstSeenAt: now, sources: [...new Set([...oldSources, ...sources])],
    });
    const before = previous.get(mint);
    const result = classify(o.metrics, before ? { state: before.state, code: before.code, reserveUsd: before.metrics.reserveUsd, reserveHigh: before.reserveHigh, metrics: before.metrics } : null,
      o.poolCreatedAt, now.getTime(), `${mint}|${now.toISOString()}`);
    stateRows.push({
      mint, asOf: now, state: result.state, score: result.score, trendingRank: rank,
      // The main pool is stored with the metrics, so a later read can tell a pool change from a market change.
      signals: packSignals(result.signals), metrics: { ...o.metrics, pool: o.pool }, code: result.code, why: result.why,
    });
    if (before && before.state !== result.state) {
      transitionRows.push({ mint, asOf: now, fromState: before.state, toState: result.state, reason: result.why });
    }
  }
  // One statement per 200 tokens. An existing image is kept; a missing one is filled from this observation.
  for (let index = 0; index < tokenRows.length; index += 200) {
    await database.insert(tokens).values(tokenRows.slice(index, index + 200)).onConflictDoUpdate({
      target: tokens.mint,
      set: { pool: sql`excluded.pool`, dex: sql`excluded.dex`, sources: sql`excluded.sources`, image: sql`coalesce(${tokens.image}, excluded.image)` },
      setWhere: sql`(${tokens.pool}, ${tokens.dex}, ${tokens.sources}, ${tokens.image})
        is distinct from (excluded.pool, excluded.dex, excluded.sources, coalesce(${tokens.image}, excluded.image))`,
    });
  }
  // The snapshot, its states and its transitions appear together, so no reader sees a snapshot without its rows.
  const payload = { trending: trending.found.map((pool) => pool.mint), requests: usage.requests, errors, methodology: m.version, goldenReads: golden.reads };
  const snapshot = await database.transaction(async (tx) => {
    const [created] = await tx.insert(snapshots).values({
      asOf: now, source: sourceMode(), payload,
    }).returning({ id: snapshots.id });
    for (let index = 0; index < stateRows.length; index += 200) {
      await tx.insert(tokenStates).values(stateRows.slice(index, index + 200).map((row) => ({ ...row, snapshotId: created.id })));
    }
    if (transitionRows.length) await tx.insert(transitions).values(transitionRows);
    return created;
  });
  await dataChanged();
  await pruneHistory();

  await enrichInfo(pro ? 80 : 6);
  await ensureDailyReport();
  if (usage.requests !== payload.requests) {
    await database.update(snapshots).set({ payload: { ...payload, requests: usage.requests } }).where(eq(snapshots.id, snapshot.id));
  }
  // Sectors, names and images filled by enrichment.
  await dataChanged();
  return { id: snapshot.id, asOf: now.toISOString(), tokens: seen.size, transitions: transitionRows.length, requests: usage.requests, errors };
}
