# Token Pulse architecture

How the system collects, stores and serves its findings. The product and its rules are in the [concept](CONCEPT.md), setup is in the [README](../README.md#setup).

```mermaid
flowchart LR
  CG[CoinGecko API] --> C[Hourly collector<br/>GitHub Actions]
  C --> R[Lifecycle rules]
  R --> S[(JSON snapshot store)]
  S --> A[Hono API<br/>Vercel function]
  CG -. trades, holders, wallet balances<br/>on request .-> A
  A --> W[React screens]
  A --> P[PNG cards and X drafts]
```

| Layer | Implementation |
| --- | --- |
| Runtime | Node.js 24, strict TypeScript, Hono. The same app runs locally and on Vercel |
| Data | Official CoinGecko TypeScript SDK with an Analyst key, public GeckoTerminal API without one |
| Storage | Packed JSON files compressed with Zstandard, no database |
| Client | React, React Router, TanStack Query, Vite, Tailwind CSS, Radix, Recharts |
| Media | Satori and resvg, 1200 × 675 PNG |

## Code map

| Path | Owns |
| --- | --- |
| [server/snapshot.ts](../server/snapshot.ts) | Collection: discover pools, pick the main pool, classify, store |
| [server/quota.ts](../server/quota.ts) | Holds a snapshot while the CoinGecko account is ahead of its monthly plan |
| [server/universe/](../server/universe/pools.ts), [server/detectors/](../server/detectors/zombie.ts) | Pool normalization and the Zombie signals |
| [server/lifecycle/](../server/lifecycle/classify.ts) | State rules and every reading built on them: flow, heat, Golden, durability, outcomes |
| [server/exit.ts](../server/exit.ts), [server/wallet.ts](../server/wallet.ts) | Exit Capacity and Wallet Check |
| [server/views/](../server/views/pulse.ts) | One builder per screen |
| [server/copy/](../server/copy/templates.ts) | Text templates and their checks |
| [server/media/](../server/media/card.ts) | Daily Research editions, PNG cards, link previews |
| [server/storage/](../server/storage/store.ts), [server/store.ts](../server/store.ts) | Store files, and the questions screens ask of them |
| [server/app.ts](../server/app.ts), [server/security.ts](../server/security.ts) | Routes, cache headers, limits, origin check |
| [shared/](../shared/methodology.ts) | Parameters, types and rules used by both sides |
| [web/src/screens/](../web/src/screens/MarketPulse.tsx) | One file per screen |
| [scripts/](../scripts/snapshot.ts) | Commands in `package.json` |
| [validation/](../validation/README.md) | Locks, grades, frozen cases, controls and the calculation map |

[validation/calculations.json](../validation/calculations.json) traces each of the 24 results from its CoinGecko field to formula, code, screen and tests. **Proof & Trust** shows the same map.

## Collection

1. Read trending and new Solana pools. With an Analyst key, sample older pools by age with Pool Megafilter.
2. Read known pools again in batches: validation tokens first, then half of the budget for the newest tokens and half for those not read for the longest time.
3. Keep one main pool per mint, read the trades of Golden candidates, and classify each token against its previous reading.
4. Write the snapshot, its moves and a Daily Research edition when one is due. Then thin the history by [retention](#retention).

Locally a scheduler collects every `SNAPSHOT_INTERVAL_MINUTES` (15 by default, 0 turns it off). The hosted app does not collect, see [Hosted store](#hosted-store).

## CoinGecko client

Every call goes through [server/coingecko.ts](../server/coingecko.ts). It accepts Solana market paths, keeps up to 2,000 responses in memory and shares identical calls in flight. Starts are at least 150 ms apart with an Analyst key and 2.6 s without one. It backs off on rate limits and rejects redirects.

| Endpoint, under `/onchain/networks/solana` unless noted | Cache | Used for |
| --- | --- | --- |
| `trending_pools`, `new_pools`, `pools/multi/{pools}` | 5 min | Every snapshot |
| `/onchain/pools/megafilter` | 5 min | Launch cohorts by age. Analyst |
| `tokens/{mint}/pools` | 10 min | Token Autopsy, live reading in Wallet Check |
| `pools/{pool}/trades/range`, `pools/{pool}/trades` | 5 min | Who traded, Golden checks |
| `pools/{pool}/ohlcv/hour` | 10 min | Charts, Pool Migration |
| `pools/{pool}/liquidity_events` | 30 min | Liquidity added and removed. Analyst |
| `tokens/{mint}/info` | 6 h | Category, holders, CoinGecko coin link |
| `tokens/{mint}/holders_chart`, `tokens/{mint}/top_holders` | 60 min | Holder growth, Exit Capacity. Analyst |
| `tokens/{mint}` | 24 h | Missing token icons |
| `/onchain/wallets/{address}/balances` | 10 min, without the address | Wallet Check. Analyst |

One snapshot on December 27, 2026 took 531 requests, about 380,000 a month at one an hour. The Analyst plan includes 500,000 a month. `pnpm usage` prints the account's use.

**Quota guard.** Before every snapshot, [server/quota.ts](../server/quota.ts) reads `/key` and compares the credits used this month with a plan: `quota.collectShare` (90%) of the monthly credits, spread evenly over the UTC month. Ahead of the plan the snapshot is skipped, the last one stays on the screens, and the next run asks again. The count is of the whole account, so another product on the same key slows collection here. The remaining 10% is for live reads, which the guard does not stop. If CoinGecko does not report the credits, the snapshot is taken with a warning.

## API

| Route | Returns |
| --- | --- |
| `GET /api/pulse` | Market Pulse. `scope` is `trending`, `all` or `watch`, `compare` is in days |
| `GET /api/tokens` | Token Screener rows. `view=compact` is the small index for the shell, `view=lite` leaves out texts, `format=packed` sends any of them without repeated keys |
| `GET /api/feed` | Moves with their reasons and outcomes |
| `GET /api/liquidity`, `/api/liquidity/pools` | Liquidity map, reserve by venue and launchpad |
| `GET /api/tokens/{mint}` | Token Autopsy. `snapshot` and `move` pin a finding |
| `GET /api/tokens/{mint}/chart`, `/depth`, `/read`, `/icon` | Parts of one token |
| `GET /api/survival` | Launch cohorts |
| `GET /api/research`, `/api/research/{id}` | Daily Research editions |
| `GET /api/proof/forward`, `/forward.csv`, `/outcomes.csv`, `/forward/{id}/{kind}` | Locks, grades and downloads |
| `GET …/share`, `/api/share/…` | X draft with PNG, and public preview pages |
| `POST /api/tokens/dex-map/share` | Card of the filtered DEX map |
| `POST /api/wallet` | Wallet Check for `{"address": "…"}` |
| `POST /api/research`, `/api/snapshots/refresh` | Local only. A hosted deployment answers 403 |

Snapshot routes accept `snapshot` with a stored ID. A thinned or unknown one answers 404.

**Response size.** Vercel allows 4.5 MB for a response sent in one piece, counted before its CDN compresses it. The function therefore sends Brotli, or gzip to a client without Brotli, and streams a body over 4 MB to a client that reads neither. The app asks for its token lists with `format=packed`, the form of [shared/pack.ts](../shared/pack.ts): each key is written once and `unpack` returns the same JSON. The price path in Token Screener rows has six significant digits, since it only draws a sparkline. Every other number is sent as stored.

| Response, snapshot of December 27, 2026 19:49 UTC, 1,341 tokens | JSON | gzip | Brotli |
| --- | ---: | ---: | ---: |
| `/api/tokens` | 4,298 KB | 405 KB | 331 KB |
| `/api/tokens?format=packed` | 2,987 KB | 431 KB | 261 KB |
| `/api/tokens?view=compact` | 1,125 KB | 183 KB | 164 KB |
| `/api/tokens?view=compact&format=packed` | 711 KB | 160 KB | 149 KB |

**HTTP caching.** Shared snapshot responses stay 20 minutes on the edge and 2 minutes in the browser, single-token evidence 2 minutes on the edge. For 5 more minutes the edge answers with the old snapshot response while it reads a new one. The edge keeps one copy per `Accept-Encoding` value, so the job that warms it sends the value browsers send. Personal queries, errors and Wallet Check use `no-store`. The server also keeps built views in memory until the store changes. The browser polls every 5 minutes.

## Storage

There is no database. The snapshot store is a directory of compressed JSON files (`STORE_DIR`, default `data/store`) and one `manifest.json` that names them. A `.json.zst` file holds JSON packed by [shared/pack.ts](../shared/pack.ts), without repeated keys and with similar values together, compressed with Zstandard. No value is rounded or left out. The API reads the files it needs for a request and keeps the parsed ones in memory. [Files and lock](../server/storage/files.ts) · [Format](../server/storage/format.ts) · [Reads and writes](../server/storage/store.ts)

| File | Data | Read by |
| --- | --- | --- |
| `manifest.json` | Store version, the list of full snapshots (ID, time, access mode, token count) and every file with its size and SHA-256 | Every request |
| `snapshots/<time>-<id>` | One full snapshot: each token's state, rule code, score, trending rank, signal evidence, metric windows and reason, with upstream errors and the methodology version | Every screen. A comparison reads two of them: the snapshot shown and the one 6h, 24h or 7 days before it |
| `timeline` | State and pool reserve of every token in every snapshot of the last `history.days`, every move, and the trending totals of each snapshot | Move Confirmation, State Durability, A day later, Golden retention |
| `history/<shard>` | The same readings by token with full metrics, in 64 shards by mint, and the token's moves | Token Autopsy, and the collector for the previous state |
| `moves/<day>` | Moves of one UTC day with the reason and the metrics before and at the move | Lifecycle Feed, Market Pulse |
| `tokens` | Mint, main pool, name, symbol, icon, launchpad, DEX, sector, first seen, sources | Every screen |
| `info` | CoinGecko token info: categories, description, holders, links | Token Autopsy |
| `reports` | Daily Research editions as published | Daily Research |
| `evidence/<mint>-<move>` | The trade sample and pool candles first read after a move ([The event record](CONCEPT.md#token-autopsy)) | Token Autopsy |

**Writes.** Every file name ends with a part of its own SHA-256, so a stored file never changes. A write adds the new files, replaces the manifest last and then deletes the files it no longer names. A reader sees the store before the write or after it. One process writes at a time: `<store>.lock` holds its PID, and a lock left by a process that is gone is taken over. Reading needs no lock.

**Formats.** The store is in format 2. Format 1 held gzipped JSON in `.json.gz` files and is still read. The first write to a format 1 store converts every file, reads it back and compares it with the original before the manifest names it. So the hosted store converts itself in the hourly job that follows a release.

### Comparisons over 6h and 24h

A comparison reads two snapshot files and never the whole history. The earlier side is the stored snapshot nearest the target time: for Liquidity Flow within `liquidityFlow.toleranceHours` of `liquidityFlow.hours` (6h ± 1h), for Market Pulse the newest snapshot at least the chosen number of days old. When there is none in the window, the reading is Unknown. Nothing is interpolated.

### Retention

| Age of a snapshot | Stored in full |
| --- | --- |
| Up to `history.hotHours` (72h) | Every snapshot |
| Up to `history.slotDays` (14 days) | The newest of each `history.slotHours` (6h) slot of the UTC day, so an older snapshot still has one about 6h and 24h before it |
| Up to `history.days` (35 days) | The newest of each UTC day |
| Older | Nothing. A token without a reading left is dropped with its metadata |

The window ends at the newest snapshot, so an outage thins nothing. The timeline keeps state and reserve of thinned snapshots for the full 35 days, a move keeps the metrics on both sides of it, and a token always keeps its last full reading, since the next snapshot classifies against it. Reports stay as published. A link to a thinned snapshot answers 404, and "Since publication" is left out of an edition whose snapshot was thinned.

### Hosted store

1. The hourly GitHub Actions job runs `pnpm store:pull`, `pnpm snapshot`, `pnpm storage:audit` and `pnpm store:push`. The push replaces the only commit of the `snapshots` branch, so the repository does not grow. It is refused if the branch moved since the pull.
2. The job calls the Vercel Deploy Hook. The install step in [vercel.json](../vercel.json) runs `scripts/store-pull.ts`, which checks every file against the manifest, and the function ships with `data/store`. A failed pull fails the build, and the previous deployment keeps serving.
3. The function only reads. Refresh and new editions answer 403, Token Autopsy does not keep new evidence there, and a deployment without a store answers 503.

Repository secrets: `COINGECKO_API`, `VERCEL_DEPLOY_HOOK` and `TOKEN_PULSE_URL`. The Vercel project needs `COINGECKO_API` for live reads. The `snapshots` branch carries its own `vercel.json` that turns off deployments for data commits.

### Sizes and limits

Measured on December 28, 2026 with the history of December 12–27. The function and the projection are scaled from format 1.

| | Size |
| --- | ---: |
| Store, 19 snapshots in full and 371 in the timeline | 43 MB, 53 MB in format 1 |
| Vercel function with the store | about 49 MB of 250 MB allowed |
| Projection for a full 35-day window | about 100 MB |

Hourly collection makes up to 24 deployments a day, and Vercel Hobby allows 100. If `pnpm storage:audit` reports more than 180 MB, shorten `history.days`. The first hosted deployment of December 28, 2026 answered `/api/pulse` in 0.8 s.

Vercel Blob was not used: its Hobby plan allows 2,000 writes a month and blocks access for 30 days after that. Hourly collection would pass the limit within two days.

## External links

[shared/links.ts](../shared/links.ts) builds every link to GeckoTerminal, Solscan and CoinGecko, and only from a valid Solana address or signature. GeckoTerminal links open the main pool. Without a known pool the button is dimmed.

## Share links

`/api/share/…` returns a small page with Open Graph and X tags, then opens the finding in the app. The preview, the PNG and the screen read the same snapshot and move. `PUBLIC_ORIGIN` sets the public address when the host header is not enough. A `localhost` link has no preview.

## Token icons

An avatar uses the CoinGecko image, then the image in the token's onchain metadata (Token-2022 or Metaplex, read from `SOLANA_RPC_URL`), then a monogram. The server fetches only from allowed hosts, over HTTPS, without redirects and with size limits.

## Security and privacy

[test/security.test.ts](../test/security.test.ts) checks each rule.

- **API key.** Only the server reads it. The browser talks to `/api` alone. Keys stay in `.env`, Vercel settings and repository secrets.
- **Other sites cannot spend it.** Write routes accept the app's own origin. Wallet Check is limited to 6 checks a minute and 60 a day per connection, and 2,000 a day in total. The limits are kept per process, so each serverless instance has its own.
- **Wallet address.** It travels in a POST body and is never logged, stored, returned or put in a URL. Balances are cached for 10 minutes under a hash. The connection asks for the public address only.
- **Token content.** Images load from allowed hosts only. SVG from tokens is never served.
- **Pages.** The content security policy allows scripts and requests from the app only.
