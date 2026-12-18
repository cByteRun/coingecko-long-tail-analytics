# Capacity audit

Measured December 16, 2026 on a disposable copy of the stopped local PGlite backup. The newest snapshot was 10:19 UTC. The copy contains 269 snapshots since December 12 and is a workload sample for Neon. Production Neon usage, cache hit rates and visitor traffic were unavailable. Storage and transfer figures below use decimal MB and GB.

## CoinGecko

`pnpm usage` initially returned **65,456 used out of 500,000 monthly credits** and a 500 requests/minute limit. After the measured collection it returned **65,896 used, 434,104 remaining**. The numbers cover the account, including any local collection and other keys. [CoinGecko usage endpoint](https://docs.coingecko.com/reference/api-usage)

- Analyst collection schedules up to 5 trending + 10 new + 8 launch pages + 30 batched pool reads per snapshot. Up to 80 token info reads follow, one per pending token. At 24 snapshots/day, the combined allowance for these stages is 95,760 calls in 30 days before retries.
- In the last 24 hours of the copy, 37 local snapshots selected an average of 15.65 Golden reads. This counter measures candidates. A candidate can read up to 20 trade pages and a setup can also fetch a holder chart. For 720 snapshots/month, the planning scenario with full discovery and enrichment and one request per selected candidate is about 107,000 calls. Using 21 per selected candidate would give about 332,000 calls at the same observed candidate rate. Visitor calls, retries and differences in candidate count are additional.
- Successful collection now records outbound attempts in `snapshots.payload.requests` and in the collection response. Historical rows stored zero. Scheduled Vercel fallback collection uses the same recent-snapshot check as the GitHub recovery job, avoiding an extra full collection when the hourly job has succeeded. Both checks use the newest successful snapshot.
- One real Analyst collection on the disposable copy at **17:50 UTC** returned **439 attempts**, 1,332 states, 298 transitions and no collection errors. The persisted row contained 439 attempts and 38 Golden selections. All 1,332 signal arrays were written in the compact format. At 439 attempts every hour for 30 days, collection would take **316,080 attempts/month**. The roughly 184,000-credit difference to the account plan is capacity for other calls only if collection costs and account use follow that scenario. One snapshot cannot establish an upper bound.
- A live Token Autopsy may fetch trades, pool lists, candles, holders and liquidity events. Reopening a cached public endpoint on the same instance shares the result for its TTL. Wallet balances go through Wallet Check separately. One wallet lookup per day for 100 users is up to 3,000 initial balance calls/month at zero cache hits, before retries and any follow-up evidence.

## Storage

| Relation | Physical size with indexes |
| --- | ---: |
| `token_states` | 781.5 MB |
| `tokens` | 54.7 MB |
| `transitions` | 12.9 MB |
| `event_evidence` | 2.6 MB |
| Entire database | 866.8 MB |

There were 355,761 states, 69,872 tokens and 45,337 moves. The newest 24 snapshots averaged 1,337.5 states. At 2.20 KB per state including indexes, one hourly snapshot adds about 2.94 MB and a year adds about 25.7 GB before pruning. The hosted cap of 350,000 retains about 11 days at that collection rate. `tokens` and `transitions` keep growing after the state cap kicks in. Extrapolating the latest sample per snapshot (9,374 new tokens and 8,036 moves across 37 snapshots) puts those two relations alone at roughly 2.3 GB of additional data/year at hourly collection. That projection is sensitive to launch volume and token-info payloads.

Exporting all state rows as ordered JSON grouped by snapshot and compressing each of the newest 24 with gzip gave **56.15 MB → 6.69 MB**. This is about 1.22 GB per six months or 2.44 GB per year for full hourly state archives at the observed average. Metadata, move evidence, object indexes and retries are outside that estimate. Database schema changes such as storing numeric token IDs, encoding state and signal codes, and extracting repeated strings can reduce row size. A full year inside a dedicated 800 MB table budget would require roughly 68 bytes per state including indexes. The sample averaged 209 bytes/state even as gzip-compressed snapshot JSON.

Reinserting the same 32,100 states into probe tables with the same indexes gave 70.81 MB at `toast_tuple_target = 2040`, 70.81 MB at 1280 and 70.71 MB at 768. Lowering the threshold saved about 0.15% at best on this sample.

Encoding signals as ordered JSON tuples reduced the same indexed table from **70.81 MB to 58.51 MB (17.4%)**. Every original signal in the 32,100 rows round-tripped exactly. New writes use the compact encoding and the reader accepts historical object rows. At the measured rate, 350,000 compact states occupy approximately **638 MB**, compared with 772 MB using the sample's original encoding. This is a freshly written table estimate, before storage from dead tuples or other relations. With the other relations starting at this copy's roughly 85 MB and growing at the projected 2.3 GB/year, the remaining space would last **about 44 days** at steady state, before further report growth or bloat. At the sampled hourly rate, 100 years of full states would still take about 2.1 TB with compact rows or 244 GB at the measured archive compression. Unbounded token metadata, transitions and reports prevent a century-scale fixed storage budget even with the existing state-row cap.

## Transfer and user capacity

Neon Free provides 1 GB of Postgres storage, 5 GB/month of project egress and 100 CU-hours/month. Object Storage has its own 5 GB capacity and shares project egress. [Neon pricing](https://neon.com/pricing)

These measurements count bytes in `JSON.stringify(result.rows)` for each SQL query made by the API. They estimate result size without measuring the Postgres wire protocol, Neon metering or CDN traffic. The routes ran in the order shown, starting with an empty application cache and reusing the same process. HTTP response sizes matched before and after.

| Route | Before | After |
| --- | ---: | ---: |
| Market Pulse, trending with 7-day comparison | 28.27 MB | 8.20 MB |
| Liquidity | 13.30 MB | 4.87 MB |
| Lifecycle Feed | 4.69 MB | 2.54 MB |
| Token index, after Pulse | 33 B | 33 B |
| Daily Research | 6.61 MB | 2.83 MB |
| Survival Study | 7.06 MB | 2.45 MB |
| Market Pulse with a previous-visit time, warm process | 2.37 MB | 0.68 MB |
| Repeat Market Pulse on same process | 33 B | 33 B |

The snapshot join selects the latest transition per returned token and omits unused token info JSON. Move checks are scoped in SQL, transition rows return the fields used by their evidence, and durability baselines return counts. Comparing the SQL durability tally against full move reads for Alive → Declining, Zombie → Reviving and Alive → Golden produced identical counts and first dates. For 1,110 tokens with earlier observations in the latest snapshot, the collector's cumulative JSON inputs for prior metrics and metadata fell from **1.23 MB to 0.24 MB**. Classifying with the projected prior metrics produced the same complete result for all 1,110 tokens. Collection skips updates when persisted metadata matches. The public edge freshness window is five minutes, and GitHub only warms it after a production deployment. Scheduled collections no longer introduce a separate set of full screen reads. A warm-origin repeat needs one data-version query.

One hundred sequential warm-process visits with distinct previous-visit timestamps returned HTTP 200 and read **68.12 MB total**, with a maximum of 0.682 MB per visit. With one such visit per user per day for 30 days, 100 daily users project to **2.04 GB/month** in this proxy. A 3 GB screen budget after reserving 2 GB for collection and other activity covers approximately **146 daily users** under that single-request warm scenario. At 8.20 MB for a cold Pulse and zero cache hits, the same 3 GB covers **12 daily users** before additional screen calls. To keep 100 daily users under that 3 GB allocation, the modeled 2.04 GB in personal reads leaves capacity for roughly 116 extra cold Pulse reads per month. Multiple screens per visit, cache misses and background queries must fit the same budget. Verify the production mix and actual SQL wire transfer in Neon console before claiming a capacity limit.

## Limits of the original capacity audit

A fixed cap over a century needs bounded retention across every growing relation, including token metadata and transitions, or an external archive sized for the full history. The original capacity pass compacted new rows and reduced traffic. Historical rows kept their original encoding. The managed database and edge cache were not load-tested.

## Six- and twelve-month design

1. Serve public screen projections through a shared cache keyed by snapshot, methodology and supported public filters. Publish them after collection and let the edge serve the same version to every reader. Measure the hourly publishing job because it uses database egress too. For personal reads, fetch a bounded move list or compute the personalized selection in SQL with an explicit limit and the full-window counts. Keep wallet addresses out of shared caches.
2. Keep full-resolution observations for a rolling hot window. At the measured rate, seven days of states would consume about 0.49 GB before space for other relations and row churn. Preserve published reports, compact move evidence and daily market/cohort aggregates so long-range reads can run without loading full snapshots. Bound metadata and transitions by bytes as well as age. Give frequently used query fields typed columns and keep rarely read detail with the archived observation.
3. Archive full state snapshots as compressed objects before hosted pruning, with a manifest, checksum and restore test. Use the same snapshot IDs, observation times and methodology version. Move evidence and older Token Autopsy links need an archive-backed read path. Keep grading evidence hot through both forward-test windows. At the measured compression rate the state archive would fit a 5 GB object bucket for a year. Verify the additional evidence and archive-download egress before committing that budget.
4. For CoinGecko, retain the shared client and add a cross-instance cache for public token/pool metadata and completed historical windows. Store only bounded, reusable results outside Neon Postgres. Use the measured collection count and endpoint cache misses to decide whether to change launch sampling or Golden reads, since those changes affect coverage.

## Production cost optimizations

| Priority | Bottleneck and baseline | Implemented | Expected effect and limits |
| --- | --- | --- | --- |
| P0 | Edge revalidation. Code used 300s. A public production `GET /api/tokens?view=lite` on December 17 returned `s-maxage=60`, `x-vercel-cache: MISS`, 316,385 gzip bytes and 14.8s server time. | Shared snapshot JSON uses a 1,200s CDN TTL, 60s stale-while-revalidate and 120s browser freshness. Token evidence and individual editions use 120s at the edge. Wallet Check, personal windows and errors use `no-store`. | Under sustained reads of the same key in one region, about 60 → 3 freshness expirations/hour compared with the public probe, or 12 → 3 compared with the code baseline. Actual Function and Neon savings depend on regions, variants, evictions and query cost. A new snapshot can take another poll after edge refresh to appear in an active tab. |
| P0 | Browser traffic. The main live queries polled every 60s, including the personalized Market Pulse, which bypasses the edge. | Five-minute live polling, two-minute HTTP freshness for shared JSON and 30-minute in-memory query retention. Market Pulse loads the previous-visit variant only when its window qualifies, using the shared snapshot ID as part of the key. | Scheduled foreground polls fall from 60 to 12 per hour per active query. A qualifying personal Pulse can make about one origin read per observed snapshot per active tab, plus remounts after query eviction or explicit retries. At the prior warm personal query size (0.68 MB), removing 59 repeated reads from an hour of continuous use would avoid about 40 MB of SQL result JSON per tab, before protocol overhead. |
| P0 | Shell payload. The shell used `view=lite` on every screen. | `view=compact` serves the fields the shell and other index consumers read. The full and lite views retain their existing contract. | Snapshot 2428, 2026-12-16 10:19 UTC, 1,337 rows: lite **2,072,378 → 1,127,138 bytes** of JSON, and **315,352 → 194,692 bytes** with Node gzip, a 38.3% gzip reduction on the original copy. The same comparison after pruning and rewriting the copy measured 39.3%, with a different row order. This changes HTTP transfer and browser parsing. Building the projection still uses the cached Screener view. At one uncached body per hour for 100 open tabs, the smaller response saves approximately 12.1 MB/hour of browser transfer in that scenario. |
| P1 | Retained history. The sample database was 866.8 MB, with 781.5 MB in `token_states`. | Optional `HOSTED_DAILY_HISTORY=1`: keep at least 72h full resolution, latest complete snapshot per older UTC day, 35-day age limit and existing 350,000-state emergency cap. | A sampled hourly workload with 10 days would retain roughly 79–102 snapshots (up to 23 extra hot hours for UTC-day alignment), or about 230–270 MB total with compact signal rows and 85 MB in other relations. At 35 days, roughly 340–395 MB with those same assumptions. This projects a compacted relation. Metadata and transition growth, indexes, row churn, branch history and backup usage affect the actual bill. |
| P1 | Metadata. `tokens.info` held selected CoinGecko fields, including unused nested launchpad details. CoinGecko response caching is an in-process LRU, and the database has no raw response cache or API request log table. | New enrichment writes omit `twitter` and `launchpadDetails`. Existing metadata is still readable. `pnpm storage:audit` measures the historical footprint of those keys. | The old sample holds 8.97 MB of stored `info` values, of which about 3.50 MB is attributable to those keys by `pg_column_size`. This does not support a 3–4× whole-database savings claim. Rewriting historical rows for this alone adds write amplification. |

### Measured retention trial

The historical database above was copied again before the trial. It contains fewer than four days at the local collection cadence, so it is a stress sample for the hot window. With daily retention, **355,761 → 319,520** states and **269 → 239** snapshots with states. All **176,597** states in the final 48h and **45,337** transitions remained. Physical database size was **866.8 MB** both before and immediately after deletion and **777.6 MB** after rewriting `token_states` on the copy with `VACUUM FULL ANALYZE`. This reproduces why deleting rows alone is an inadequate measure of physical reclamation. The 10- and 35-day estimates above use the hourly production cadence and the measured compact tuple rate of approximately 1.82 KB/state.

### Local verification before pushing

Use a copy of a stopped PGlite database with existing snapshots. Both audits can run locally without Vercel or Neon credentials. Run each command after the previous one exits so the copies are never opened by two processes.

```sh
DATABASE_URL= PGLITE_DIR=/path/to/copy pnpm cache:audit
DATABASE_URL= PGLITE_DIR=/path/to/copy pnpm storage:audit
pnpm test --maxWorkers=2
pnpm typecheck
pnpm build
```

`cache:audit` compares both projections at the same snapshot, prints gzip sizes and cache headers, and verifies conditional 304s. `storage:audit` previews state loss without applying daily retention. The retention test applies the SQL to a disposable embedded database and checks the UTC boundary, repeated application, recent observation counts and recorded transitions. The Vercel hit-rate and Neon billing verification below belongs to the separate rollout after pushing.

### Hosted rollout and verification

1. Run `pnpm storage:audit` against a Neon read-only connection or a disposable branch. It reports physical relation sizes, current state count, the daily-only prune count and metadata bytes. To audit a stopped local copy explicitly, run `DATABASE_URL= PGLITE_DIR=/path/to/copy pnpm storage:audit`. Record a restorable Neon backup or branch before enabling deletion. Preserve full-resolution local copies for seven-day validation and any historical replay.
2. Deploy the cache changes and compare identical public GETs twice from one region. Record `x-vercel-cache`, `cdn-cache-control`, `content-encoding`, downloaded bytes and response time. Compare 24h of Vercel Function invocations, regional cache outcomes and transferred bytes against similar traffic. In Neon compare active compute/CU-hours, transferred bytes and relation sizes. Use the actual project plan and invoice terms. Published Launch pricing lists $0.106/CU-hour, $0.35/GB-month and 500 GB of egress per project. Storage savings of 0.6 GB would amount to about $0.21/month at that storage rate. Compute and Function activity can be more material. [Neon plans](https://neon.com/docs/introduction/plans) · [Neon scale to zero](https://neon.com/docs/introduction/compute-lifecycle) · [Vercel cache headers](https://vercel.com/docs/caching/cache-control-headers)
3. On the backup branch, enable `HOSTED_DAILY_HISTORY=1` and collect a snapshot. Check state counts for the most recent 48h, transitions, the 6h Liquidity Flow inputs and the 24h/48h follow-ups for recent observations. Check pinned Autopsy and Market Pulse links and the Historical Track Record before enabling the policy in production. Once enabled, archived views read the daily sample. Old pinned links can lose their original snapshot, and comparisons around an old move can have missing or later evidence. Daily sampling cannot reconstruct the exact earlier interval from the retained daily point. Stored snapshot headers, transitions and published reports survive daily pruning. The forward grader uses sealed inputs and fresh CoinGecko reads. [Forward protocol](VALIDATION_FORWARD.md)
4. Track reusable pages and actual Neon storage over subsequent collections. For an immediate physical reduction, first measure a branch rewrite. A production `VACUUM FULL` needs an approved maintenance window and space for the rewrite. Setting the flag back to 0 stops further daily pruning. Restore from the retained backup or archive to recover removed rows.

Production Neon billing and aggregate Vercel usage were unavailable during this audit. The public probe, local benchmarks and hourly model measure different things. They provide a baseline for rollout and do not establish a 100-user capacity guarantee.
