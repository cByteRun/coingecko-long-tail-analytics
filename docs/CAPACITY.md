# Capacity audit

Two passes: the CoinGecko budget and HTTP payloads were measured on December 16–17, 2026, the JSON snapshot store on December 28, 2026. Figures use decimal MB. [How the store works](ARCHITECTURE.md#storage)

## Why there is no database

The hosted app used Neon Postgres. From December 26 at about 09:05 UTC every request that needed stored data answered 503 within a second: the database connection failed. The Neon Free plan allows 1 GB of storage, 5 GB of egress a month and 100 CU-hours ([Neon pricing](https://neon.com/pricing)). The December 16 audit measured 866.8 MB of storage and 8.2 MB read from the database for one cold Market Pulse, so a used-up allowance is the likely cause. The Neon console was not checked, so it is not confirmed.

The JSON store ships with the deployment. Serving a screen makes no network read of stored data, so no storage service has a quota that can stop the app.

Vercel Blob was the other option. Its Hobby allowance is 2,000 writes and 10,000 uncached reads a month, and going over it blocks access for 30 days ([Vercel Blob pricing](https://vercel.com/docs/vercel-blob/usage-and-pricing)). Hourly collection that rewrites the 60 to 130 files of the store would pass the write limit within two days.

## CoinGecko

`pnpm usage` initially returned **65,456 used out of 500,000 monthly credits** and a 500 requests/minute limit. After the measured collection it returned **65,896 used, 434,104 remaining**. The numbers cover the account, including any local collection and other keys. [CoinGecko usage endpoint](https://docs.coingecko.com/reference/api-usage)

- Analyst collection schedules up to 5 trending + 10 new + 8 launch pages + 30 batched pool reads per snapshot. Up to 80 token info reads follow, one per pending token. At 24 snapshots/day, the combined allowance for these stages is 95,760 calls in 30 days before retries.
- In the last 24 hours of the copy, 37 local snapshots selected an average of 15.65 Golden reads. This counter measures candidates. A candidate can read up to 20 trade pages and a setup can also fetch a holder chart. For 720 snapshots/month, the planning scenario with full discovery and enrichment and one request per selected candidate is about 107,000 calls. Using 21 per selected candidate would give about 332,000 calls at the same observed candidate rate. Visitor calls, retries and differences in candidate count are additional.
- Collection records outbound attempts in the snapshot's payload and in its response. Snapshots before December 16 stored zero. The recovery slot at minute 47 skips when the newest snapshot is less than 50 minutes old, so a normal hour is collected once.
- One real Analyst collection on the disposable copy at **17:50 UTC** returned **439 attempts**, 1,332 states, 298 transitions and no collection errors. The stored payload contained 439 attempts and 38 Golden selections. All 1,332 signal arrays were written in the compact format. At 439 attempts every hour for 30 days, collection would take **316,080 attempts/month**. The roughly 184,000-credit difference to the account plan is capacity for other calls only if collection costs and account use follow that scenario. One snapshot cannot establish an upper bound.
- A live Token Autopsy may fetch trades, pool lists, candles, holders and liquidity events. Reopening a cached public endpoint on the same instance shares the result for its TTL. Wallet balances go through Wallet Check separately. One wallet lookup per day for 100 users is up to 3,000 initial balance calls/month at zero cache hits, before retries and any follow-up evidence.

## Snapshot store

Measured on the history of December 12–27: 371 snapshots, 492,317 readings, 104,592 tokens and 73,313 moves, imported from a stopped copy of the local PGlite database.

| | Size |
| --- | ---: |
| PGlite directory | 1.4 GB |
| JSON store, all 371 snapshots in full | 154 MB |
| JSON store after [retention](ARCHITECTURE.md#retention), 19 snapshots in full | 52.9 MB |

| Part of the 52.9 MB | MB |
| --- | ---: |
| `history` | 20.5 |
| `tokens` | 10.9 |
| `moves` | 6.9 |
| `timeline` | 5.7 |
| `snapshots` (about 0.25 each) | 4.7 |
| `info` | 2.2 |
| `evidence` | 1.9 |
| `reports` | 0.1 |

**The same answers.** 27 API responses of the last Postgres version were saved and compared with the JSON store holding all snapshots. States, metrics, texts and counts matched. Two kinds of difference remained: the order of items with the same time, and with it which of several tied moves is featured; and the count of moves in 24h and 48h, which the SQL query had cut off at 5,000 rows (fixed, see the [changelog](../CHANGELOG.md)).

**Speed.** One local run of each version, in one process, default screens already warm:

| Request | Postgres (PGlite) | JSON store |
| --- | ---: | ---: |
| Market Pulse at an earlier snapshot | 17.7 s | 0.9 s |
| Market Pulse at an earlier snapshot, 1-day comparison | 26.6 s | 0.8 s |
| Liquidity with fallback to an earlier map | 10.0 s | 0.1 s |
| Survival Study | 4.9 s | 0.04 s |
| Token Autopsy at an earlier snapshot | 6.0–6.6 s | 0.3 s |

**On Vercel.** A local `vercel build` puts 59 MB into the function, 53 MB of it the store. Vercel allows 250 MB. The function code run in its read-only mode answered the first Market Pulse in 1.9 s from a cold process and used 650 MB of memory after eight screens. The hosted deployment itself has not been measured yet.

**Collection.** One Analyst snapshot into a copy of this store on December 27 at 21:55 UTC took 157 s and 531 CoinGecko requests, stored 1,326 tokens and 348 moves without errors, and used 780 MB of memory.

**Projection.** At one snapshot an hour with about 1,340 readings and 250 new tokens each, a full 35-day window holds about 840 snapshots in the timeline, 137 of them in full, and about 210,000 tokens. Scaling the parts above gives roughly 125 MB, half of the function limit. The number of new tokens drives it. If `pnpm storage:audit` reports more than 180 MB, shorten `history.days` first.

**Deployments.** Hourly collection makes up to 24 deployments a day; Vercel Hobby allows 100. The `snapshots` branch always holds one commit.

## HTTP payloads

| Bottleneck and baseline | Implemented | Expected effect and limits |
| --- | --- | --- |
| Edge revalidation. Code used 300s. A public production `GET /api/tokens?view=lite` on December 17 returned `s-maxage=60`, `x-vercel-cache: MISS`, 316,385 gzip bytes and 14.8s server time. | Shared snapshot JSON uses a 1,200s CDN TTL, 60s stale-while-revalidate and 120s browser freshness. Token evidence and individual editions use 120s at the edge. Wallet Check, personal windows and errors use `no-store`. | Under sustained reads of the same key in one region, about 60 → 3 freshness expirations/hour compared with the public probe, or 12 → 3 compared with the code baseline. Actual Function savings depend on regions, variants and evictions. A new snapshot can take another poll after edge refresh to appear in an active tab. |
| Browser traffic. The main live queries polled every 60s, including the personalized Market Pulse, which bypasses the edge. | Five-minute live polling, two-minute HTTP freshness for shared JSON and 30-minute in-memory query retention. Market Pulse loads the previous-visit variant only when its window qualifies, using the shared snapshot ID as part of the key. | Scheduled foreground polls fall from 60 to 12 per hour per active query. A qualifying personal Pulse can make about one origin read per observed snapshot per active tab, plus remounts after query eviction or explicit retries. |
| Shell payload. The shell used `view=lite` on every screen. | `view=compact` serves the fields the shell and other index consumers read. The full and lite views retain their existing contract. | Snapshot 2428, 2026-12-16 10:19 UTC, 1,337 rows: lite **2,072,378 → 1,127,138 bytes** of JSON, and **315,352 → 194,692 bytes** with Node gzip, a 38.3% gzip reduction on the original copy. The same comparison after pruning and rewriting the copy measured 39.3%, with a different row order. This changes HTTP transfer and browser parsing. Building the projection still uses the cached Screener view. At one uncached body per hour for 100 open tabs, the smaller response saves approximately 12.1 MB/hour of browser transfer in that scenario. |

`pnpm cache:audit` compares the two token index projections at the same snapshot, prints gzip sizes and cache headers, and verifies conditional 304s.
